import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest'
import {as} from './helpers'

// D5 — the flag is read live, so each test can set it.
const flag=vi.hoisted(()=>({on:false}))
vi.mock('@/lib/config',async load=>{
  const real=await load<typeof import('@/lib/config')>()
  return {...real,get ASSISTANT_CAN_EDIT_IMAGES(){return flag.on}}
})
import * as media from '@/lib/services/media'
import {store,runWith} from '@/lib/services/store'
import {readImageInfo} from '@/lib/image-info'
import {CENTRE,coverFor,focalStyle,getImage,sectionLabels,slotDefs} from '@/lib/home-media'
import {MAX_IMAGE_BYTES,canEditImages,clampFocal,imageErrorMessage,validateAlt,validateImage,validateWidth} from '@/lib/image-upload'
import type {ImageErrorCode} from '@/lib/media-types'
import type {Identity,Result} from '@/lib/types'

const bytesOf=(n:number[])=>new Uint8Array(n).buffer
const str=(s:string)=>[...s].map(c=>c.charCodeAt(0))
const u16=(n:number)=>[n>>8&255,n&255],u32=(n:number)=>[...u16(n>>>16),...u16(n&65535)]
const png=(w:number,h=1000)=>bytesOf([0x89,0x50,0x4E,0x47,13,10,26,10,...u32(13),...str('IHDR'),...u32(w),...u32(h),8,2,0,0,0])
const ok=<T,>(r:Result<T>):T=>{if(!r.ok)throw Error(r.error);return r.data}
const code=(r:Result<unknown>)=>r.ok?'ok':r.error

/** Same as `as`, with the mock failure switch from the page address. */
const withSwitch=<T,>(mockUpload:string,fn:()=>Promise<T>)=>runWith({cookies:{'rts-review':'owner','rts-mfa':'owner'},mockError:false,mockUpload,writes:[]},fn)
async function upload(slotKey:string,{width=2400,name='photo.png'}={}){
  const bytes=png(width)
  const t=ok(await as('owner',()=>media.requestImageUpload({slotKey,name,type:'image/png',size:bytes.byteLength})))
  expect(await as('owner',()=>media.putMockImage(t.assetId,async()=>bytes))).toBeNull()
  return t.assetId
}
async function ready(slotKey:string,o?:{width?:number;name?:string}){const id=await upload(slotKey,o);return ok(await as('owner',()=>media.finaliseImageUpload(id)))}
const assign=(key:string,assetId:string,alt='A quiet shore',focal=CENTRE)=>as('owner',()=>media.assignSlot(key,{assetId,alt,focal}))

beforeEach(()=>{store.media={assets:[],uploads:{},slots:{},history:{}};flag.on=false})
afterEach(()=>{flag.on=false})

describe('image validation', ()=>{
  it('accepts JPEG, PNG, WebP and AVIF', ()=>{
    for(const [name,type] of [['a.jpg','image/jpeg'],['a.JPEG','image/jpeg'],['a.png','image/png'],['a.webp','image/webp'],['a.avif','image/avif']])
      expect(validateImage({name,type,size:1})).toBeNull()
  })
  it('rejects SVG, also when renamed or mislabelled', ()=>{
    for(const [name,type] of [['a.svg','image/svg+xml'],['a.png','image/svg+xml'],['a.svg','image/png'],['a.svgz','image/png']])
      expect(validateImage({name,type,size:1})).toBe('type')
  })
  it('rejects every other type, mismatched extensions and empty files', ()=>{
    for(const [name,type] of [['a.gif','image/gif'],['a.heic','image/heic'],['a.pdf','application/pdf'],['a.png','image/jpeg'],['a','image/png'],['a.png',''],['a.png','toString']])
      expect(validateImage({name,type,size:1})).toBe('type')
    expect(validateImage({name:'a.png',type:'image/png',size:0})).toBe('type')
  })
  it('caps the file size', ()=>{
    expect(validateImage({name:'a.png',type:'image/png',size:MAX_IMAGE_BYTES})).toBeNull()
    expect(validateImage({name:'a.png',type:'image/png',size:MAX_IMAGE_BYTES+1})).toBe('size')
  })
  it('checks the minimum width', ()=>{
    expect(validateWidth(1200,1200)).toBeNull()
    expect(validateWidth(1199,1200)).toBe('too-small')
  })
  it('requires alt text unless the slot is decorative', ()=>{
    expect(validateAlt('  ',false)).toBeTruthy()
    expect(validateAlt('A shore',false)).toBeNull()
    expect(validateAlt('',true)).toBeNull()
    expect(validateAlt('x'.repeat(251),true)).toBeTruthy()
  })
  it('keeps the focal point inside the image', ()=>{
    expect(clampFocal({x:-1,y:2})).toEqual({x:0,y:1})
    expect(clampFocal({x:NaN,y:.333})).toEqual({x:.5,y:.33})
  })
  it('has plain words for every error code', ()=>{
    for(const c of ['type','size','too-small','too-large','stopped','processing-failed','in-use','forbidden'] satisfies ImageErrorCode[])
      expect(imageErrorMessage(c)).toMatch(/^[A-Z].*\.$/)
    expect(imageErrorMessage('too-small',{minWidth:1200})).toContain('1200')
    expect(imageErrorMessage('in-use',{slots:'Tier 1 photo'})).toContain('Tier 1 photo')
    expect(imageErrorMessage('Nothing here yet.')).toBe('Nothing here yet.')
  })
})

describe('reading the real format and size', ()=>{
  const sof=(w:number,h:number)=>[0xFF,0xC0,...u16(17),8,...u16(h),...u16(w),3,...Array<number>(9).fill(0)]
  const exif=(o:number)=>{const body=[...str('Exif'),0,0,...str('MM'),...u16(42),...u32(8),...u16(1),...u16(0x0112),...u16(3),...u32(1),...u16(o),0,0,...u32(0)];return [0xFF,0xE1,...u16(body.length+2),...body]}
  it('reads PNG and JPEG', ()=>{
    expect(readImageInfo(png(800,600))).toEqual({mime:'image/png',width:800,height:600})
    expect(readImageInfo(bytesOf([0xFF,0xD8,...sof(800,600)]))).toEqual({mime:'image/jpeg',width:800,height:600})
  })
  it('applies the rotation stored by phones', ()=>{
    expect(readImageInfo(bytesOf([0xFF,0xD8,...exif(6),...sof(4000,3000)]))).toEqual({mime:'image/jpeg',width:3000,height:4000})
    expect(readImageInfo(bytesOf([0xFF,0xD8,...exif(1),...sof(4000,3000)]))).toEqual({mime:'image/jpeg',width:4000,height:3000})
  })
  it('reads WebP and AVIF', ()=>{
    expect(readImageInfo(bytesOf([...str('RIFF'),0,0,0,0,...str('WEBPVP8X'),10,0,0,0,0,0,0,0,0x5F,0x09,0,0xE7,0x03,0]))).toEqual({mime:'image/webp',width:2400,height:1000})
    expect(readImageInfo(bytesOf([...u32(16),...str('ftypavif'),0,0,0,0,...u32(20),...str('ispe'),0,0,0,0,...u32(2000),...u32(900)]))).toEqual({mime:'image/avif',width:2000,height:900})
  })
  it('refuses anything else without throwing', ()=>{
    for(const b of [[],[0xFF,0xD8],[0xFF,0xD8,0xFF,0xC0],str('<svg xmlns="http://www.w3.org/2000/svg"/>'),str('RIFF0000WEBP')])expect(readImageInfo(bytesOf(b))).toBeNull()
  })
})

describe('permissions', ()=>{
  const calls=(id:string):[string,()=>Promise<Result<unknown>>][]=>[
    ['list',()=>media.listImageSections()],['get',()=>media.getSlot('page.about')],['history',()=>media.listSlotHistory('page.about')],
    ['request',()=>media.requestImageUpload({slotKey:'page.about',name:'a.png',type:'image/png',size:10})],
    ['finalise',()=>media.finaliseImageUpload(id)],['assign',()=>media.assignSlot('page.about',{assetId:id,alt:'x',focal:CENTRE})],
    ['reset',()=>media.resetSlot('page.about')],['delete',()=>media.deleteAsset(id)],
  ]
  it('refuses members, visitors and (flag off) assistants on every call', async()=>{
    const a=await ready('page.about'),before=JSON.stringify(store.media.slots)
    for(const id of ['visitor','member','empty','u-new','assistant'] as Identity[])
      for(const [name,fn] of calls(a.id))expect([id,name,code(await as(id,fn))]).toEqual([id,name,'forbidden'])
    expect(JSON.stringify(store.media.slots)).toBe(before)
    expect(store.media.assets.find(x=>x.id===a.id)?.deletedAt).toBeUndefined()
  },60000)
  it('refuses the owner without a verified security code', async()=>{
    for(const [,fn] of calls('x'))expect(code(await runWith({cookies:{'rts-review':'owner'},mockError:false,writes:[]},fn))).toBe('forbidden')
  })
  it('lets the assistant in only when the flag is on', async()=>{
    expect(canEditImages('assistant')).toBe(false)
    flag.on=true
    expect(canEditImages('assistant')).toBe(true)
    expect(canEditImages('member')).toBe(false)
    const a=await ready('page.about')
    expect(code(await as('assistant',()=>media.assignSlot('page.about',{assetId:a.id,alt:'A shore',focal:CENTRE})))).toBe('ok')
    expect(code(await as('member',()=>media.resetSlot('page.about')))).toBe('forbidden')
  })
  it('lets the owner do everything', async()=>{
    const a=await ready('page.about')
    expect(code(await assign('page.about',a.id))).toBe('ok')
    expect(code(await as('owner',()=>media.resetSlot('page.about')))).toBe('ok')
  })
  it('checks permission before reading an uploaded file', async()=>{
    const t=ok(await as('owner',()=>media.requestImageUpload({slotKey:'page.about',name:'a.png',type:'image/png',size:10}))),read=vi.fn()
    expect(await as('assistant',()=>media.putMockImage(t.assetId,read))).toBe('forbidden')
    expect(await as('visitor',()=>media.putMockImage(t.assetId,read))).toBe('forbidden')
    expect(read).not.toHaveBeenCalled()
  })
})

describe('upload', ()=>{
  it('validates again on the server', async()=>{
    const req=(name:string,type:string,size:number)=>as('owner',()=>media.requestImageUpload({slotKey:'page.about',name,type,size}))
    expect(code(await req('a.svg','image/svg+xml',10))).toBe('type')
    expect(code(await req('a.png','image/png',MAX_IMAGE_BYTES+1))).toBe('size')
    expect((await as('owner',()=>media.requestImageUpload({slotKey:'nope',name:'a.png',type:'image/png',size:1}))).ok).toBe(false)
  })
  it('finalises a good image', async()=>{
    const a=await ready('page.about')
    expect(a).toMatchObject({status:'ready',width:2400,height:1000,mime:'image/png',usedBy:[]})
    expect(media.readMockImage(a.id)?.mime).toBe('image/png')
  })
  it('refuses an image narrower than the slot needs', async()=>{
    const id=await upload('page.about',{width:600})
    expect(code(await as('owner',()=>media.finaliseImageUpload(id)))).toBe('too-small')
    expect(media.readMockImage(id)).toBeNull()
  })
  it('refuses bytes that are not the image they claim to be', async()=>{
    const bytes=bytesOf(str('<svg onload="alert(1)"/>'))
    const t=ok(await as('owner',()=>media.requestImageUpload({slotKey:'page.about',name:'a.png',type:'image/png',size:bytes.byteLength})))
    await as('owner',()=>media.putMockImage(t.assetId,async()=>bytes))
    expect(code(await as('owner',()=>media.finaliseImageUpload(t.assetId)))).toBe('type')
  })
  it('a file that never arrived, was cut short or sent twice is "stopped"', async()=>{
    const t=ok(await as('owner',()=>media.requestImageUpload({slotKey:'page.about',name:'a.png',type:'image/png',size:png(2400).byteLength})))
    expect(code(await as('owner',()=>media.finaliseImageUpload(t.assetId)))).toBe('stopped')
    expect(await as('owner',()=>media.putMockImage(t.assetId,async()=>png(2400).slice(0,5)))).toBe('stopped')
    expect(await as('owner',()=>media.putMockImage(t.assetId,async()=>png(2400)))).toBe('stopped')
    expect(await as('owner',()=>media.putMockImage('unknown',async()=>png(2400)))).toBe('stopped')
  })
  it('simulates failures with the mockUpload switch, and works without it', async()=>{
    const t=ok(await as('owner',()=>media.requestImageUpload({slotKey:'page.about',name:'a.png',type:'image/png',size:png(2400).byteLength})))
    expect(await withSwitch('stopped',()=>media.putMockImage(t.assetId,async()=>png(2400)))).toBe('stopped')
    expect(await as('owner',()=>media.putMockImage(t.assetId,async()=>png(2400)))).toBeNull()
    expect(code(await withSwitch('processing-failed',()=>media.finaliseImageUpload(t.assetId)))).toBe('processing-failed')
    expect((await ready('page.about')).status).toBe('ready')
  })
})

describe('assign, reset and history', ()=>{
  it('assigns, trims the alt text and clamps the focal point', async()=>{
    const a=await ready('page.about')
    ok(await assign('page.about',a.id,'  A shore ',{x:.2,y:9}))
    expect(media.publicSlotImages()).toEqual({'page.about':{src:a.variants[0].key,alt:'A shore',focal:{x:.2,y:1}}})
    expect(ok(await as('owner',()=>media.getSlot('page.about')))).toMatchObject({isDefault:false,src:a.variants[0].key,alt:'A shore'})
  })
  it('needs alt text on a meaningful slot only', async()=>{
    const a=await ready('home.chapter.philosophy')
    expect((await assign('home.chapter.philosophy',a.id,' ')).ok).toBe(false)
    expect((await assign('home.chapter.coaching',a.id,'')).ok).toBe(true)
  })
  it('checks the width again for the slot being filled', async()=>{
    const a=await ready('page.philosophyEnd',{width:1000})
    expect(code(await assign('page.philosophy',a.id))).toBe('too-small')
  })
  it('refuses unknown slots, unknown images and images that are not ready', async()=>{
    const id=await upload('page.about')
    expect((await assign('page.about',id)).ok).toBe(false)
    expect((await assign('page.about','nope')).ok).toBe(false)
    expect((await assign('__proto__',id)).ok).toBe(false)
  })
  it('reset goes back to the default and keeps the image in the history', async()=>{
    const a=await ready('page.about');ok(await assign('page.about',a.id,'First',{x:.1,y:.2}))
    expect(ok(await as('owner',()=>media.listSlotHistory('page.about')))).toEqual([])
    ok(await as('owner',()=>media.resetSlot('page.about')))
    expect(media.publicSlotImages()).toEqual({})
    expect(ok(await as('owner',()=>media.getSlot('page.about')))).toMatchObject({isDefault:true,src:getImage('page.about').src})
    expect(ok(await as('owner',()=>media.listSlotHistory('page.about')))).toMatchObject([{assetId:a.id,alt:'First',focal:{x:.1,y:.2}}])
  })
  it('lists earlier images newest first, once each, without the current one', async()=>{
    const [a,b,c]=[await ready('page.about'),await ready('page.about'),await ready('page.about')]
    for(const x of [a,b,c,a,c])ok(await assign('page.about',x.id))
    expect(ok(await as('owner',()=>media.listSlotHistory('page.about'))).map(h=>h.assetId)).toEqual([a.id,b.id])
    ok(await assign('page.about',b.id))
    expect(ok(await as('owner',()=>media.listSlotHistory('page.about'))).map(h=>h.assetId)).toEqual([c.id,a.id])
    expect(ok(await as('owner',()=>media.listSlotHistory('page.contact')))).toEqual([])
  },30000)
})

describe('deleting an image', ()=>{
  it('is refused while in use and names the slots', async()=>{
    const a=await ready('page.about')
    ok(await assign('page.about',a.id));ok(await assign('page.contact',a.id))
    const r=await as('owner',()=>media.deleteAsset(a.id))
    expect(r).toMatchObject({ok:false,error:'in-use',fieldErrors:{slots:'About portrait, Contact photo'}})
    expect(media.readMockImage(a.id)).not.toBeNull()
  })
  it('works once nothing uses it, and drops it from the history', async()=>{
    const a=await ready('page.about')
    ok(await assign('page.about',a.id));ok(await as('owner',()=>media.resetSlot('page.about')))
    expect((await as('owner',()=>media.deleteAsset(a.id))).ok).toBe(true)
    expect(media.readMockImage(a.id)).toBeNull()
    expect(ok(await as('owner',()=>media.listSlotHistory('page.about')))).toEqual([])
    expect((await assign('page.about',a.id)).ok).toBe(false)
  })
})

describe('slot definitions and getImage', ()=>{
  it('has unique keys, and every section is listed', async()=>{
    expect(new Set(slotDefs.map(d=>d.key)).size).toBe(slotDefs.length)
    const s=ok(await as('owner',()=>media.listImageSections()))
    expect(s.flatMap(x=>x.slots.map(y=>y.def.key)).sort()).toEqual(slotDefs.map(d=>d.key).sort())
    expect(new Set(slotDefs.map(d=>d.section))).toEqual(new Set(Object.keys(sectionLabels)))
  })
  it('has a default alt exactly where the slot is meaningful, and no film posters (D2)', ()=>{
    for(const d of slotDefs){expect(!!d.defaultAlt).toBe(!d.decorative);expect(d.minWidth).toBeGreaterThan(600);expect(d.key).not.toMatch(/film|poster/)}
  })
  it('falls back to the default for every empty slot', ()=>{
    for(const d of slotDefs)expect(getImage(d.key,media.publicSlotImages())).toEqual({src:d.defaultSrc,alt:d.defaultAlt,focal:CENTRE,decorative:d.decorative})
  })
  it('uses the uploaded image when there is one', ()=>{
    expect(getImage('page.about',{'page.about':{src:'/x',alt:'A',focal:{x:0,y:1}}})).toEqual({src:'/x',alt:'A',focal:{x:0,y:1},decorative:true})
  })
  it('adds no style for a centred image', ()=>{
    expect(focalStyle(CENTRE)).toBeUndefined()
    expect(focalStyle({x:.25,y:1})).toEqual({objectPosition:'25% 100%'})
  })
  it('an audio cover beats the fallback art', ()=>{
    const get=(k:Parameters<typeof getImage>[0])=>getImage(k)
    expect(coverFor({sortOrder:4},get).src).toBe(getImage('audio.fallback.1').src)
    expect(coverFor({sortOrder:4,coverUrl:'/c.jpg',coverAlt:'C'},get)).toMatchObject({src:'/c.jpg',alt:'C'})
  })
})
