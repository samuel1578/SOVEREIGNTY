// PLAN.md Sprint 5.8 — what an uploaded file really is. The browser's Content-Type is a hint; these functions read the
// bytes. `sniffAudio` decides MP3 or M4A from the magic bytes, and the duration probe reads the real length (MP3 frame
// header or the MP4 `mvhd` atom) instead of trusting the number the browser sent. Pure: no Node or DOM APIs.

export type AudioMime='audio/mpeg'|'audio/mp4'

const u32=(b:Uint8Array,at:number)=>((b[at]<<24)>>>0)+((b[at+1]<<16)>>>0)+((b[at+2]<<8)>>>0)+(b[at+3]>>>0)
const u64=(b:Uint8Array,at:number)=>u32(b,at)*4294967296+u32(b,at+4)
/** The first index of a four-character box name in `[from, to)`, or -1. */
function findAscii(b:Uint8Array,text:string,from=0,to=b.length):number{
  const first=text.charCodeAt(0)
  for(let i=Math.max(0,from);i<=Math.min(to,b.length)-text.length;i++){
    if(b[i]!==first)continue
    let ok=true
    for(let j=1;j<text.length;j++)if(b[i+j]!==text.charCodeAt(j)){ok=false;break}
    if(ok)return i
  }
  return -1
}

/** MPEG audio bitrates (kbps) for Layer III, indexed by the MPEG version group: 1 = MPEG-1, 2 = MPEG-2/2.5. */
const BITRATES:Record<number,readonly number[]>={1:[0,32,40,48,56,64,80,96,112,128,160,192,224,256,320],2:[0,8,16,24,32,40,48,56,64,80,96,112,128,144,160]}
const SAMPLE_RATES:Record<number,readonly number[]>={1:[44100,48000,32000],2:[22050,24000,16000],0:[11025,12000,8000]}

type Mp3Frame={start:number;length:number;bitrate:number;sampleRate:number;mono:boolean;version:number;samples:number}
/** A valid Layer III frame header at or after `from`, or null. */
function mp3Frame(b:Uint8Array,from:number):Mp3Frame|null{
  for(let i=Math.max(0,from);i+4<=b.length;i++){
    if(b[i]!==0xff||(b[i+1]&0xe0)!==0xe0)continue
    const versionBits=(b[i+1]>>3)&3,layer=(b[i+1]>>1)&3
    if(versionBits===1||layer!==1)continue // Layer III only; duration and frame length are defined below
    const bitrateIndex=(b[i+2]>>4)&0xf,rateIndex=(b[i+2]>>2)&3,padding=(b[i+2]>>1)&1
    if(bitrateIndex===0||bitrateIndex===15||rateIndex===3)continue
    const version=versionBits===3?1:versionBits===2?2:0
    const bitrate=BITRATES[version===1?1:2][bitrateIndex],sampleRate=SAMPLE_RATES[version][rateIndex]
    if(!bitrate||!sampleRate)continue
    const length=Math.floor((version===1?144:72)*bitrate*1000/sampleRate)+padding
    if(length<4)continue
    return {start:i,length,bitrate,sampleRate,mono:((b[i+3]>>6)&3)===3,version,samples:version===1?1152:576}
  }
  return null
}
/** True when a valid-sounding MPEG frame header exists near the start (any layer: enough to call the file MP3). */
function looksLikeMp3(b:Uint8Array):boolean{
  for(let i=0;i+4<=Math.min(b.length,4096);i++){
    if(b[i]!==0xff||(b[i+1]&0xe0)!==0xe0)continue
    const versionBits=(b[i+1]>>3)&3,layer=(b[i+1]>>1)&3
    if(versionBits===1||layer===0)continue
    const bitrateIndex=(b[i+2]>>4)&0xf,rateIndex=(b[i+2]>>2)&3
    if(bitrateIndex>0&&bitrateIndex<15&&rateIndex<3)return true
  }
  return false
}

/** The real container format, from the first bytes. Null when it is neither MP3 nor M4A. */
export function sniffAudio(b:Uint8Array):AudioMime|null{
  if(b.length>=10&&b[0]===0x49&&b[1]===0x44&&b[2]===0x33)return 'audio/mpeg' // ID3v2 tag
  if(b.length>=12&&b[4]===0x66&&b[5]===0x74&&b[6]===0x79&&b[7]===0x70)return 'audio/mp4' // `ftyp` box
  if(looksLikeMp3(b))return 'audio/mpeg'
  return null
}

/** Length of an MP3 in seconds, from the first frame's bitrate (CBR) or its Xing/Info frame count (VBR). */
export function mp3Duration(b:Uint8Array,totalSize:number):number|null{
  let start=0
  if(b.length>=10&&b[0]===0x49&&b[1]===0x44&&b[2]===0x33){
    const size=((b[6]&0x7f)<<21)|((b[7]&0x7f)<<14)|((b[8]&0x7f)<<7)|(b[9]&0x7f)
    start=10+size+((b[5]&0x10)?10:0)
  }
  const f=mp3Frame(b,start)
  if(!f)return null
  const side=f.version===1?(f.mono?17:32):(f.mono?9:17)
  const at=f.start+4+side
  const xing=findAscii(b,'Xing',at,Math.min(b.length,f.start+f.length+4))
  const info=xing<0?findAscii(b,'Info',at,Math.min(b.length,f.start+f.length+4)):xing
  const header=info<0?-1:info
  if(header>=0&&header+12<=b.length){
    const flags=u32(b,header+4)
    if(flags&1){
      const frames=u32(b,header+8)
      if(frames>0)return frames*f.samples/f.sampleRate
    }
  }
  const seconds=(Math.max(0,totalSize-start))*8/(f.bitrate*1000)
  return Number.isFinite(seconds)&&seconds>0?seconds:null
}

/** Length of an M4A/MP4 in seconds, from the `mvhd` box. Works when `mvhd` is in the bytes passed in. */
export function mp4Duration(b:Uint8Array):number|null{
  const at=findAscii(b,'mvhd')
  if(at<0)return null
  const version=b[at+4]
  if(version===1){
    if(at+36>b.length)return null
    const timescale=u32(b,at+24),duration=u64(b,at+28)
    return timescale>0?duration/timescale:null
  }
  if(at+24>b.length)return null
  const timescale=u32(b,at+16),duration=u32(b,at+20)
  return timescale>0?duration/timescale:null
}

/** The best duration the bytes allow: MP3 from the head, M4A from the tail (where `moov` usually is) then the head. */
export function probeDuration(mime:AudioMime,head:Uint8Array,tail:Uint8Array|null,totalSize:number):number|null{
  if(mime==='audio/mpeg')return mp3Duration(head,totalSize)
  return mp4Duration(tail??head)??mp4Duration(head)
}
