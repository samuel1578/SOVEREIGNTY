import {beforeEach,describe,expect,it,vi} from 'vitest'
import {as} from './helpers'
// SECURITY-REVIEW.md F-05, F-06
const req=vi.hoisted(()=>({cookies:[{name:'rts-review',value:'owner'},{name:'rts-mfa',value:'owner'}]}))
vi.mock('next/headers',()=>({cookies:async()=>({getAll:()=>req.cookies,set:()=>{}}),headers:async()=>new Headers()}))
vi.mock('next/server',async load=>({...await load<typeof import('next/server')>(),connection:async()=>{}}))
import * as media from '@/lib/services/media'
import * as route from '@/app/api/mock-images/[id]/route'
import {store} from '@/lib/services/store'
import {readImageInfo} from '@/lib/image-info'
import {MAX_IMAGE_DIMENSION,MAX_IMAGE_PIXELS,validatePixels} from '@/lib/image-upload'

const u32=(n:number)=>[n>>>24,n>>16&255,n>>8&255,n&255],str=(s:string)=>[...s].map(c=>c.charCodeAt(0))
const png=(w:number,h:number,extra='')=>new Uint8Array([0x89,0x50,0x4E,0x47,13,10,26,10,...u32(13),...str('IHDR'),...u32(w),...u32(h),8,2,0,0,0,...str(extra)]).buffer
const EVIL='<script>alert(1)</script>'.padEnd(29)
const evil=()=>new Uint8Array(str(EVIL)).buffer
const ticket=async(size:number)=>{const r=await as('owner',()=>media.requestImageUpload({slotKey:'page.about',name:'a.png',type:'image/png',size}));if(!r.ok)throw Error(r.error);return r.data.assetId}
const put=(id:string,b:ArrayBuffer)=>as('owner',()=>media.putMockImage(id,async()=>b))
const finalise=(id:string)=>as('owner',()=>media.finaliseImageUpload(id))
const props=(id:string)=>({params:Promise.resolve({id})})
const get=(id:string)=>route.GET(new Request('https://site.test/x'),props(id))
beforeEach(()=>{store.media={assets:[],uploads:{},slots:{},history:{}}})

describe('F-05 a ticket works once', ()=>{
  it('the fixture: same length as a good image', ()=>expect(evil().byteLength).toBe(png(2000,1000).byteLength))
  it('refuses a second PUT, before reading it', async()=>{
    const id=await ticket(29);expect(await put(id,png(2000,1000))).toBeNull()
    const read=vi.fn(async()=>evil());expect(await as('owner',()=>media.putMockImage(id,read))).toBe('stopped')
    expect(read).not.toHaveBeenCalled()
  })
  it('the original attack: a slow PUT cannot replace validated bytes', async()=>{
    const id=await ticket(29);let go=()=>{};const gate=new Promise<void>(r=>{go=r})
    const slow=as('owner',()=>media.putMockImage(id,async()=>{await gate;return evil()}))
    expect(await put(id,png(2000,1000))).toBe('stopped')
    expect((await finalise(id)).ok).toBe(false)
    go();await slow
    const r=await finalise(id)
    expect(r).toMatchObject({ok:false,error:'type'})
    expect(media.readMockImage(id)).toBeNull()
  })
  it('a PUT still arriving when the upload is finalised or removed is dropped', async()=>{
    const id=await ticket(29);let go=()=>{};const gate=new Promise<void>(r=>{go=r})
    const slow=as('owner',()=>media.putMockImage(id,async()=>{await gate;return evil()}))
    store.media.assets[0].status='ready';go()
    expect(await slow).toBe('stopped');expect(store.media.uploads[id].bytes).toBeUndefined()
  })
  it('a failed PUT spends the ticket too', async()=>{
    const id=await ticket(29);expect(await as('owner',()=>media.putMockImage(id,async()=>{throw Error('cut')}))).toBe('stopped')
    expect(await put(id,png(2000,1000))).toBe('stopped')
  })
  it('refuses a PUT after finalise, and the image is unchanged', async()=>{
    const id=await ticket(29);await put(id,png(2000,1000));const r=await finalise(id)
    expect(r).toMatchObject({ok:true,data:{sha256:expect.stringMatching(/^[0-9a-f]{64}$/)}})
    expect(await put(id,evil())).toBe('stopped')
    const http=await route.PUT(new Request('https://site.test/x',{method:'PUT',body:EVIL,headers:{'content-length':'29'}}),props(id))
    expect(http.status).toBe(400)
    expect((await get(id)).status).toBe(200)
    expect(new Uint8Array(await (await get(id)).arrayBuffer())).toEqual(new Uint8Array(png(2000,1000)))
    expect((await finalise(id)).ok).toBe(false)
  })
})

describe('F-05 serving', ()=>{
  it('refuses stored bytes that no longer match the hash', async()=>{
    const id=await ticket(29);await put(id,png(2000,1000));await finalise(id)
    store.media.uploads[id].bytes=evil()
    expect((await get(id)).status).toBe(404)
  })
  it('never serves anything that was not finalised', async()=>{
    const id=await ticket(29);await put(id,png(2000,1000));expect((await get(id)).status).toBe(404)
    Object.assign(store.media.assets[0],{status:'ready',variants:[{width:1,key:'x',bytes:1}]})
    expect((await get(id)).status).toBe(404)
  })
})

describe('F-06 pixel limits', ()=>{
  it('limits the total and each side', ()=>{
    expect(validatePixels(8660,5773)).toBeNull()
    expect(validatePixels(10_000,MAX_IMAGE_PIXELS/10_000)).toBeNull()
    expect(validatePixels(10_000,MAX_IMAGE_PIXELS/10_000+1)).toBe('too-large')
    expect(validatePixels(MAX_IMAGE_DIMENSION+1,1)).toBe('too-large')
    expect(validatePixels(1,MAX_IMAGE_DIMENSION+1)).toBe('too-large')
  })
  it.each([[60_000,60_000],[2000,4_000_000_000],[12_001,10],[10_000,5001]])('the original attack: a tiny file claiming %d × %d is refused and dropped', async(w,h)=>{
    const id=await ticket(29);await put(id,png(w,h))
    expect(await finalise(id)).toMatchObject({ok:false,error:'too-large'})
    expect((await get(id)).status).toBe(404);expect(store.media.uploads[id]).toBeUndefined()
  })
  it('an AVIF decoy size cannot hide a larger one', ()=>{
    const ispe=(w:number,h:number)=>[...u32(20),...str('ispe'),0,0,0,0,...u32(w),...u32(h)]
    const info=readImageInfo(new Uint8Array([...u32(16),...str('ftypavif'),0,0,0,0,...ispe(2000,10),...ispe(1000,60_000),...ispe(2000,10)]).buffer)!
    expect(validatePixels(info.width,info.height)).toBe('too-large')
  })
})

describe('F-06 polyglots', ()=>{
  it.each(['<html><script>alert(1)</script>','<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>','PK\u0003\u0004'])('a valid header followed by %j is only ever served as its detected image type, with nosniff', async extra=>{
    const b=png(2000,1000,extra),id=await ticket(b.byteLength);await put(id,b);expect((await finalise(id)).ok).toBe(true)
    const r=await get(id)
    expect(r.headers.get('content-type')).toBe('image/png')
    expect(r.headers.get('x-content-type-options')).toBe('nosniff')
    expect(r.headers.get('content-security-policy')).toContain('sandbox')
  })
  it('the client cannot choose the type: a declared type that is not the real one is refused', async()=>{
    const b=png(2000,1000);const t=await as('owner',()=>media.requestImageUpload({slotKey:'page.about',name:'a.jpg',type:'image/jpeg',size:b.byteLength}))
    if(!t.ok)throw Error(t.error)
    const id=t.data.assetId
    const http=await route.PUT(new Request('https://site.test/x',{method:'PUT',body:b,headers:{'content-length':String(b.byteLength),'content-type':'text/html'}}),props(id))
    expect(http.status).toBe(204)
    expect(await finalise(id)).toMatchObject({ok:false,error:'type'})
    expect((await get(id)).status).toBe(404)
  })
})
