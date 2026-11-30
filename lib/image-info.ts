import type {ImageFormat} from './media-types'
// Reads the real format and displayed size from an image's bytes (never trust the name or MIME type).
// Pure, header only. TODO(backend): sharp gives the same answers once finalise runs on R2 (PLAN.md Sprint 5.6).
export interface ImageInfo{mime:ImageFormat;width:number;height:number}

/** EXIF orientations 5–8 turn the photo on its side. */
function exifOrientation(v:DataView,start:number,end:number):number{
  if(v.getUint32(start)!==0x45786966)return 1 // 'Exif'
  const tiff=start+6,le=v.getUint16(tiff)===0x4949,ifd=tiff+v.getUint32(tiff+4,le),n=v.getUint16(ifd,le)
  for(let i=0;i<n&&ifd+14+i*12<=end;i++)if(v.getUint16(ifd+2+i*12,le)===0x0112)return v.getUint16(ifd+10+i*12,le)
  return 1
}
function jpeg(v:DataView):ImageInfo|null{
  let p=2,turned=false
  while(p+9<=v.byteLength){
    if(v.getUint8(p)!==0xFF)return null
    const m=v.getUint8(p+1)
    if(m===0xFF){p++;continue}
    const len=v.getUint16(p+2)
    // A damaged EXIF block is ignored, as browsers do.
    if(m===0xE1&&len>=16)try{turned=turned||exifOrientation(v,p+4,p+2+len)>=5}catch{}
    if(m>=0xC0&&m<=0xCF&&m!==0xC4&&m!==0xC8&&m!==0xCC){
      const h=v.getUint16(p+5),w=v.getUint16(p+7)
      return {mime:'image/jpeg',width:turned?h:w,height:turned?w:h}
    }
    if(len<2)return null
    p+=2+len
  }
  return null
}
function webp(v:DataView,tag:(p:number)=>string):ImageInfo|null{
  const of=(width:number,height:number):ImageInfo=>({mime:'image/webp',width,height})
  const u24=(p:number)=>v.getUint16(p,true)|v.getUint8(p+2)<<16
  switch(tag(12)){
    case 'VP8X':return of(u24(24)+1,u24(27)+1)
    case 'VP8L':{const b=v.getUint32(21,true);return of((b&0x3FFF)+1,(b>>>14&0x3FFF)+1)}
    case 'VP8 ':return of(v.getUint16(26,true)&0x3FFF,v.getUint16(28,true)&0x3FFF)
  }
  return null
}
function avif(v:DataView,tag:(p:number)=>string):ImageInfo|null{
  let width=0,height=0,turned=false
  // The properties sit in the header. Every `ispe` counts towards both sides, so a small decoy can't hide a large image.
  for(let p=0;p+16<=Math.min(v.byteLength,65536);p++){
    if(v.getUint8(p)!==0x69)continue // 'i'
    const t=tag(p)
    if(t==='ispe'){const w=v.getUint32(p+8),h=v.getUint32(p+12);width=Math.max(width,w);height=Math.max(height,h)}
    else if(t==='irot')turned=(v.getUint8(p+4)&1)===1
  }
  return {mime:'image/avif',width:turned?height:width,height:turned?width:height}
}
export function readImageInfo(bytes:ArrayBuffer):ImageInfo|null{
  try{
    const v=new DataView(bytes),tag=(p:number)=>String.fromCharCode(v.getUint8(p),v.getUint8(p+1),v.getUint8(p+2),v.getUint8(p+3))
    let info:ImageInfo|null=null
    if(v.getUint16(0)===0xFFD8)info=jpeg(v)
    else if(v.getUint32(0)===0x89504E47&&tag(12)==='IHDR')info={mime:'image/png',width:v.getUint32(16),height:v.getUint32(20)}
    else if(tag(0)==='RIFF'&&tag(8)==='WEBP')info=webp(v,tag)
    else if(tag(4)==='ftyp'&&/^avi[fs]$/.test(tag(8)))info=avif(v,tag)
    return info&&info.width>0&&info.height>0?info:null
  }catch{return null}
}
