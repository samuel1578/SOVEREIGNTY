import {describe,expect,it,vi} from 'vitest'
// PLAN.md Sprint 5.6 security acceptance, with the real sharp: a photo with GPS is served without it, a polyglot is
// served with nothing appended, EXIF orientation is applied, variants never exceed the source, and a decompression
// bomb is refused by the decoder's own pixel limit.
vi.mock('server-only',()=>({}))
import sharp from 'sharp'
import {displayedSize,encodeAvatar,encodeSlotImage,oneAtATime} from '@/lib/image-process'
import {variantWidths} from '@/lib/images'

const PAYLOAD='<script>alert("polyglot")</script>'
const has=(bytes:Uint8Array,text:string)=>Buffer.from(bytes).includes(Buffer.from(text))
async function photo(width:number,height:number,exif?:Record<string,Record<string,string>>,orientation?:number){
  let p=sharp({create:{width,height,channels:3,background:{r:120,g:160,b:90}}}).jpeg({quality:90})
  if(exif)p=p.withExif(exif)
  if(orientation)p=p.withMetadata({orientation})
  return new Uint8Array(await p.toBuffer())
}

describe('re-encoding (F-05, F-06)',()=>{
  it('drops GPS and every other EXIF field',async()=>{
    const src=await photo(800,600,{IFD0:{Copyright:'Camera owner'},IFD3:{GPSLatitudeRef:'N',GPSLatitude:'51/1 30/1 0/1'}})
    const before=await sharp(src).metadata()
    expect(before.exif).toBeDefined()
    expect(has(src,'Camera owner')).toBe(true)
    const out=await encodeSlotImage(src)
    for(const v of out.variants){
      const m=await sharp(v.body).metadata()
      expect(m.format).toBe('webp')
      expect(m.exif).toBeUndefined()
      expect(m.xmp).toBeUndefined()
      expect(has(v.body,'Camera owner')).toBe(false)
    }
  })
  it('a polyglot (bytes appended after the image) is served without them',async()=>{
    const src=await photo(700,500)
    const poly=new Uint8Array([...src,...Buffer.from(PAYLOAD)])
    expect(has(poly,PAYLOAD)).toBe(true)
    const out=await encodeSlotImage(poly)
    for(const v of out.variants)expect(has(v.body,PAYLOAD)).toBe(false)
  })
  it('applies the EXIF orientation: a sideways photo comes out upright',async()=>{
    const src=await photo(900,600,undefined,6)
    expect(await displayedSize(src)).toEqual({width:600,height:900})
    const out=await encodeSlotImage(src)
    const m=await sharp(out.variants.at(-1)!.body).metadata()
    expect([m.width,m.height]).toEqual([600,900])
    expect(m.orientation).toBeUndefined()
  })
})

describe('variants',()=>{
  it('makes the listed widths below the source, plus the source width, capped at 2400',async()=>{
    expect(variantWidths(3000)).toEqual([640,1024,1600,2400])
    expect(variantWidths(2000)).toEqual([640,1024,1600,2000])
    expect(variantWidths(500)).toEqual([500])
    expect(variantWidths(640)).toEqual([640])
    const out=await encodeSlotImage(await photo(1300,800))
    expect(out.variants.map(v=>v.width)).toEqual([640,1024,1300])
  })
  it('a profile photo is one square, at most 320 px',async()=>{
    const out=await encodeAvatar(await photo(1000,700))
    expect(out.variants).toHaveLength(1)
    const m=await sharp(out.variants[0].body).metadata()
    expect([m.width,m.height,m.format]).toEqual([320,320,'webp'])
  })
})

describe('limits',()=>{
  it('refuses more than 50 megapixels from the decoder itself',async()=>{
    // 8000 × 7000 = 56 MP, built cheaply as a flat PNG.
    const big=new Uint8Array(await sharp({create:{width:8000,height:7000,channels:3,background:'#fff'}}).png({compressionLevel:9}).toBuffer())
    await expect(encodeSlotImage(big)).rejects.toThrow()
  },60_000)
  it('refuses bytes that are not an image',async()=>{
    await expect(encodeSlotImage(new Uint8Array(Buffer.from('not an image at all')))).rejects.toThrow()
  })
  it('runs one finalise at a time, also after a failure',async()=>{
    const order:string[]=[]
    const slow=(n:string,ms:number,fail=false)=>oneAtATime(async()=>{order.push('start '+n);await new Promise(r=>setTimeout(r,ms));order.push('end '+n);if(fail)throw new Error(n)})
    await Promise.allSettled([slow('a',30,true),slow('b',5)])
    expect(order).toEqual(['start a','end a','start b','end b'])
  })
})
