import {beforeEach,describe,expect,it,vi} from 'vitest'
import {readFileSync} from 'node:fs'
// PLAN.md Sprints 5.6/5.7 with mocks off. F-19: another user's, an expired or a used ticket is refused the same way;
// the stored object must be the declared size and the declared type; a change is a draft through the user's client;
// an image in use can't be deleted; profile photos are saved on the member's own profile. The /img route serves
// only variants. Fake Supabase and R2 record each call.
const fake=vi.hoisted(()=>({
  rpc:{} as Record<string,{data?:unknown;error?:{code:string;message:string;details?:string}|null}>,
  asset:null as null|{width:number;status:string;purpose:string},calls:[] as string[],stamps:[] as Record<string,unknown>[],object:null as Uint8Array|null,puts:[] as string[],deleted:[] as string[],failDelete:false,putFailAt:0,stream:false,
}))
vi.mock('next/server',async o=>({...await o<object>(),connection:async()=>{}}))
vi.mock('@/lib/runtime-target',()=>({mocksOn:()=>false,reviewOn:()=>false}))
vi.mock('next/headers',()=>({cookies:async()=>({getAll:()=>[],set:()=>{}}),headers:async()=>new Headers()}))
const client=(via:string)=>({
  rpc:async(name:string,args:unknown)=>{fake.calls.push(`${via}:rpc:${name}:${JSON.stringify(args)}`);return {data:fake.rpc[name]?.data??null,error:fake.rpc[name]?.error??null}},
  from:(table:string)=>{
    const b:Record<string,unknown>={}
    let patch:Record<string,unknown>|undefined
    b.insert=(row:unknown)=>{fake.calls.push(`${via}:insert:${table}:${JSON.stringify(row)}`);return b}
    b.update=(row:Record<string,unknown>)=>{patch=row;fake.calls.push(`${via}:update:${table}`);return b}
    b.select=()=>b;b.eq=()=>b
    b.maybeSingle=async()=>({data:fake.asset,error:null})
    b.single=async()=>({data:{id:'11111111-1111-4111-8111-111111111111'},error:null})
    b.then=(ok:(v:unknown)=>unknown)=>{if(patch&&via==='service')fake.stamps.push(patch);return Promise.resolve({data:null,error:null}).then(ok)}
    return b
  },
})
vi.mock('@/lib/supabase/server',()=>({SESSION_COOKIE_OPTIONS:{},userClient:async()=>client('user')}))
vi.mock('@/lib/supabase/anon',()=>({anonClient:()=>client('anon')}))
vi.mock('@/lib/supabase/service',()=>({serviceClient:()=>client('service')}))
vi.mock('@/lib/r2',()=>({
  presignImagePut:(key:string,size:number,type:string)=>`https://r2.example/${key}?size=${size}&type=${type}`,
  readImageObject:async()=>fake.object,
  putImageObject:async(key:string)=>{if(fake.putFailAt&&fake.puts.length+1===fake.putFailAt)throw new Error('R2 PUT 500');fake.puts.push(key)},
  deleteObject:async(key:string,bucket:string)=>{if(bucket!=='images')throw new Error('wrong bucket');if(fake.failDelete)throw new Error('R2 DELETE 500');fake.deleted.push(key)},
  getImageStream:async(key:string)=>{fake.calls.push('stream:'+key);return fake.stream?{body:new ReadableStream({start(c){c.enqueue(new Uint8Array([1,2,3,4]));c.close()}}),size:4,etag:'"e"'}:null},
}))
vi.mock('@/lib/rate-limit',async o=>({...await o<object>(),limit:async()=>{}}))
import sharp from 'sharp'
import {runWith} from '@/lib/services/store'
import * as media from '@/lib/services/media'
import * as onboarding from '@/lib/services/onboarding'
import {IMAGE_PAGES,SECTION_PAGE,parseVariantPath,pickVariant} from '@/lib/images'
import {sectionLabels,slotDefs} from '@/lib/home-media'
import imageLoader from '@/lib/image-loader'
import {GET} from '@/app/img/[id]/[file]/route'
import {GET as GET_AVATAR} from '@/app/img/a/[id]/[file]/route'
import type {Role} from '@/lib/types'

const ID='11111111-1111-4111-8111-111111111111'
function as<T>(r:Role,fn:()=>Promise<T>):Promise<T>{
  const member={id:'00000000-0000-4000-a000-00000000000'+({owner:1,assistant:2,member:3} as Record<string,number>)[r],name:r,email:r+'@example.org',role:r,joinedAt:'2026-12-01'}
  return runWith({cookies:{},mockError:false,writes:[],actor:{member,staffSessionFresh:true}},fn)
}
const jpeg=async(w:number,h:number)=>new Uint8Array(await sharp({create:{width:w,height:h,channels:3,background:'#789'}}).jpeg().toBuffer())
beforeEach(()=>{fake.asset=null;fake.rpc={};fake.calls=[];fake.stamps=[];fake.object=null;fake.puts=[];fake.deleted=[];fake.failDelete=false;fake.putFailAt=0;fake.stream=false;vi.spyOn(console,'error').mockImplementation(()=>{})})

describe('upload ticket and finalise (F-19)',()=>{
  it('a ticket is a pending row by the caller, and the PUT is bound to its size and type',async()=>{
    const r=await as('owner',()=>media.requestImageUpload({slotKey:'page.about',name:'me.jpg',type:'image/jpeg',size:1234}))
    expect(r.ok).toBe(true)
    if(r.ok)expect(r.data.uploadUrl).toBe(`https://r2.example/originals/${ID}?size=1234&type=image/jpeg`)
    expect(fake.calls[0]).toBe('user:insert:media_assets:{"purpose":"slot","slot_key":"page.about","original_name":"me.jpg","mime":"image/jpeg","bytes":1234}')
  })
  it('refuses SVG, a renamed SVG and an oversized file before any ticket exists',async()=>{
    for(const f of [{name:'x.svg',type:'image/svg+xml',size:10},{name:'x.jpg',type:'image/svg+xml',size:10},{name:'x.jpg',type:'image/jpeg',size:16*1024*1024}]){
      const r=await as('owner',()=>media.requestImageUpload({slotKey:'page.about',...f}))
      expect(r.ok).toBe(false)
    }
    expect(fake.calls).toEqual([])
  })
  it("another user's, an expired or a used ticket gets one plain refusal, and nothing is read",async()=>{
    fake.rpc.claim_image_upload={error:{code:'RT410',message:'This upload link has expired or was already used. Please upload the file again.'}}
    const r=await as('owner',()=>media.finaliseImageUpload(ID))
    expect(r).toMatchObject({ok:false,error:'This upload link has expired or was already used. Please upload the file again.'})
    expect(fake.puts).toEqual([])
  })
  it('a stored object of another size, or another type, fails the asset',async()=>{
    const bytes=await jpeg(2000,1200)
    fake.rpc.claim_image_upload={data:[{purpose:'slot',slot_key:'page.about',mime:'image/jpeg',bytes:bytes.length+1}]}
    fake.object=bytes
    expect(await as('owner',()=>media.finaliseImageUpload(ID))).toMatchObject({ok:false,error:'stopped'})
    fake.rpc.claim_image_upload={data:[{purpose:'slot',slot_key:'page.about',mime:'image/png',bytes:bytes.length}]}
    expect(await as('owner',()=>media.finaliseImageUpload(ID))).toMatchObject({ok:false,error:'type'})
    // Nothing was written; the original is deleted, so each failure is stamped already cleaned.
    expect(fake.stamps.map(x=>x.status)).toEqual(['failed','failed'])
    expect(fake.stamps.every(x=>typeof x.cleaned_at==='string')).toBe(true)
    expect(fake.deleted).toEqual([`originals/${ID}`,`originals/${ID}`])
    expect(fake.puts).toEqual([])
  })
  it("refuses an image narrower than the slot's minimum",async()=>{
    const bytes=await jpeg(800,600)
    fake.rpc.claim_image_upload={data:[{purpose:'slot',slot_key:'page.about',mime:'image/jpeg',bytes:bytes.length}]}
    fake.object=bytes
    expect(await as('owner',()=>media.finaliseImageUpload(ID))).toMatchObject({ok:false,error:'too-small'})
  })
  it('writes the WebP variants, then the service role marks the asset ready',async()=>{
    const bytes=await jpeg(1300,1000)
    fake.rpc.claim_image_upload={data:[{purpose:'slot',slot_key:'page.about',mime:'image/jpeg',bytes:bytes.length}]}
    fake.object=bytes
    const r=await as('owner',()=>media.finaliseImageUpload(ID))
    expect(r.ok).toBe(true)
    expect(fake.puts).toEqual([`variants/${ID}/640.webp`,`variants/${ID}/1024.webp`,`variants/${ID}/1300.webp`])
    expect(fake.stamps).toHaveLength(1)
    expect(fake.stamps[0]).toMatchObject({status:'ready',mime:'image/jpeg',width:1300,height:1000})
    // D53 — the original (EXIF, GPS) is deleted once the variants exist and the row is ready.
    expect(fake.deleted).toEqual([`originals/${ID}`])
  })
  it('still succeeds when the original cannot be deleted (the lifecycle rule is the backstop)',async()=>{
    const bytes=await jpeg(1300,1000)
    fake.rpc.claim_image_upload={data:[{purpose:'slot',slot_key:'page.about',mime:'image/jpeg',bytes:bytes.length}]}
    fake.object=bytes
    fake.failDelete=true
    expect((await as('owner',()=>media.finaliseImageUpload(ID))).ok).toBe(true)
    expect(console.error).toHaveBeenCalled()
  })
  it('a failure after some variants were written removes them all and the original, then marks the asset failed',async()=>{
    const bytes=await jpeg(1300,1000)
    fake.rpc.claim_image_upload={data:[{purpose:'slot',slot_key:'page.about',mime:'image/jpeg',bytes:bytes.length}]}
    fake.object=bytes
    fake.putFailAt=3
    expect((await as('owner',()=>media.finaliseImageUpload(ID))).ok).toBe(false)
    expect(fake.puts).toEqual([`variants/${ID}/640.webp`,`variants/${ID}/1024.webp`])
    // The third key was attempted too, so it is removed as well (a PUT can fail after R2 stored it).
    expect(fake.deleted.sort()).toEqual([`originals/${ID}`,`variants/${ID}/1024.webp`,`variants/${ID}/1300.webp`,`variants/${ID}/640.webp`].sort())
    expect(fake.stamps.at(-1)).toMatchObject({status:'failed'})
    expect(typeof fake.stamps.at(-1)!.cleaned_at).toBe('string')
  })
  it('an assistant is refused (D23)',async()=>{
    expect(await as('assistant',()=>media.requestImageUpload({slotKey:'page.about',name:'me.jpg',type:'image/jpeg',size:1}))).toMatchObject({ok:false,error:'forbidden'})
  })
})

describe('drafts and publishing (D39)',()=>{
  it('assigning saves a draft on the slot’s page through the user’s client',async()=>{
    fake.rpc.save_image_draft={data:'2026-12-14T10:00:00.1+00:00'}
    // assetWidth reads media_assets: the fake answers no row, so the asset counts as gone.
    const r=await as('owner',()=>media.assignSlot('tier.1',{assetId:ID,alt:'A field',focal:{x:.5,y:.5}}))
    expect(r).toMatchObject({ok:false,error:'This image is no longer available. Upload it again.'})
    expect(fake.calls.some(c=>c.includes('save_image_draft'))).toBe(false)
    // A finished image wide enough for the slot is saved as the draft, on the slot's own page.
    fake.asset={width:2000,status:'ready',purpose:'slot'}
    expect(await as('owner',()=>media.assignSlot('tier.1',{assetId:ID,alt:'A field',focal:{x:.333,y:2}}))).toMatchObject({ok:true,data:{assetId:ID,focal:{x:.33,y:1}}})
    expect(fake.calls.at(-1)).toBe(`user:rpc:save_image_draft:{"slot_key":"tier.1","slot_page":"courses","asset":"${ID}","alt":"A field","focal_x":0.33,"focal_y":1,"decorative":true}`)
    // Narrower than the slot's minimum (1920 for tier photos): refused (D53).
    fake.asset={width:1200,status:'ready',purpose:'slot'}
    expect(await as('owner',()=>media.assignSlot('tier.1',{assetId:ID,alt:'',focal:{x:.5,y:.5}}))).toMatchObject({ok:false,error:'too-small'})
  })
  it('reset writes a default draft; tier photos belong to the courses page',async()=>{
    fake.rpc.save_image_draft={data:'v'}
    expect((await as('owner',()=>media.resetSlot('tier.1'))).ok).toBe(true)
    expect(fake.calls).toEqual(['user:rpc:save_image_draft:{"slot_key":"tier.1","slot_page":"courses","asset":null,"alt":"","focal_x":0.5,"focal_y":0.5,"decorative":true}'])
  })
  it('deleting an image in use is refused, naming the slots',async()=>{
    fake.rpc.delete_image_asset={error:{code:'RT423',message:'in-use',details:'page.about,tier.1'}}
    expect(await as('owner',()=>media.deleteAsset(ID))).toMatchObject({ok:false,error:'in-use',fieldErrors:{slots:'About portrait, Tier 1 photo'}})
  })
  it('publishing a page with no text goes straight to publish_page; an assistant cannot publish',async()=>{
    fake.rpc.publish_page={data:['library.hero']}
    expect(await as('owner',()=>media.publishImages('members'))).toEqual({ok:true,data:['library.hero']})
    expect(fake.calls).toEqual(['user:rpc:publish_page:{"copy_page":"library"}'])
    expect((await as('assistant',()=>media.publishImages('members'))).ok).toBe(false)
  })
  it('a page whose required text is empty is not published: the refusal names each field, and nothing goes live',async()=>{
    fake.rpc.admin_site_copy={data:[
      {key:'home.coaching.cta',draft_value:'  ',published_value:'Book a session',updated_at:'v1'},
      {key:'home.welcome.secondary',draft_value:'Read on',published_value:null,updated_at:'v1'},
    ]}
    const r=await as('owner',()=>media.publishImages('home'))
    expect(r).toEqual({ok:false,error:'Some required text is empty. Fill it in before publishing.',fieldErrors:{'home.coaching.cta':'This can’t be empty.'}})
    expect(fake.calls.some(c=>c.includes('publish_page'))).toBe(false)
  })
  it('the public read is published images only, through the anon client',async()=>{
    fake.rpc.published_images={data:[{key:'page.about',page:'about',asset_id:ID,width:1300,alt:'Her',focal_x:.2,focal_y:.8}]}
    expect(await media.publicSlotImages()).toEqual({'page.about':{src:`/img/${ID}/1300.webp`,alt:'Her',focal:{x:.2,y:.8}}})
    expect(fake.calls[0]).toMatch(/^anon:rpc:published_images/)
  })
})

describe('profile photos (D43)',()=>{
  it('a member uploads their own photo, and its address is saved on their own profile',async()=>{
    const bytes=await jpeg(320,320)
    expect((await as('member',()=>onboarding.requestAvatarUpload({name:'photo.jpg',type:'image/jpeg',size:bytes.length}))).ok).toBe(true)
    fake.calls=[]
    fake.rpc.claim_image_upload={data:[{purpose:'avatar',slot_key:null,mime:'image/jpeg',bytes:bytes.length}]}
    fake.object=bytes
    const r=await as('member',()=>onboarding.finaliseAvatarUpload(ID))
    expect(r).toEqual({ok:true,data:`/img/a/${ID}/320.webp`})
    expect(fake.puts).toEqual([`avatars/${ID}/320.webp`])
    expect(fake.calls.at(-1)).toBe('user:update:profiles')
  })
  it('a site-image ticket cannot become a profile photo',async()=>{
    const bytes=await jpeg(2000,1200)
    fake.rpc.claim_image_upload={data:[{purpose:'slot',slot_key:'page.about',mime:'image/jpeg',bytes:bytes.length}]}
    fake.object=bytes
    expect((await as('member',()=>onboarding.finaliseAvatarUpload(ID))).ok).toBe(false)
    expect(fake.calls.includes('user:update:profiles')).toBe(false)
  })
  it('SVG is refused for a profile photo',async()=>{
    expect((await as('member',()=>onboarding.requestAvatarUpload({name:'a.svg',type:'image/svg+xml',size:10}))).ok).toBe(false)
  })
})

describe('/img route and loader (5.7)',()=>{
  const get=(id:string,file:string)=>GET(new Request('https://x/img'),{params:Promise.resolve({id,file})})
  it('builds only variant keys; anything else is a 404 without touching R2',async()=>{
    for(const [id,file] of [['originals','x'],[ID,'640.jpg'],['../originals',ID],[ID,'..%2F640.webp']]){
      expect((await get(id,file)).status).toBe(404)
    }
    expect(fake.calls).toEqual([])
    await get(ID,'640.webp')
    expect(fake.calls).toEqual([`stream:variants/${ID}/640.webp`])
  })
  it('profile photos have their own route and prefix; neither route reaches the other’s keys (D53)',async()=>{
    const avatar=(id:string,file:string)=>GET_AVATAR(new Request('https://x/img/a'),{params:Promise.resolve({id,file})})
    await avatar(ID,'320.webp')
    await get(ID,'320.webp')
    expect(fake.calls).toEqual([`stream:avatars/${ID}/320.webp`,`stream:variants/${ID}/320.webp`])
    fake.calls=[]
    for(const [id,file] of [['a',`${ID}`],['a','320.webp'],[ID,'0.webp'],['avatars',ID]])expect((await get(id,file)).status).toBe(404)
    for(const [id,file] of [['variants',ID],[ID,'320.png'],[ID,'00320.webp']])expect((await avatar(id,file)).status).toBe(404)
    expect(fake.calls).toEqual([])
  })
  it('site images are public and immutable; profile photos are cached privately for a day; both nosniff and sandboxed',async()=>{
    fake.stream=true
    const site=await get(ID,'640.webp')
    const avatar=await GET_AVATAR(new Request('https://x/img/a'),{params:Promise.resolve({id:ID,file:'320.webp'})})
    expect(site.headers.get('cache-control')).toBe('public, max-age=31536000, immutable')
    expect(avatar.headers.get('cache-control')).toBe('private, max-age=86400')
    for(const r of [site,avatar]){
      expect(r.status).toBe(200)
      expect(r.headers.get('content-type')).toBe('image/webp')
      expect(r.headers.get('x-content-type-options')).toBe('nosniff')
      expect(r.headers.get('content-security-policy')).toBe("default-src 'none'; sandbox")
      expect(r.headers.get('cross-origin-resource-policy')).toBe('same-origin')
    }
  })
  it('the loader picks the smallest variant wide enough',()=>{
    const src=`/img/${ID}/1300.webp`
    expect(imageLoader({src,width:600})).toBe(`/img/${ID}/640.webp`)
    expect(imageLoader({src,width:1100})).toBe(`/img/${ID}/1300.webp`)
    expect(imageLoader({src,width:3840})).toBe(`/img/${ID}/1300.webp`)
    expect(pickVariant(`/img/${ID}/2400.webp`,1200)).toBe(`/img/${ID}/1600.webp`)
    expect(imageLoader({src:'https://images.unsplash.com/p?w=2000&q=70',width:828})).toBe('https://images.unsplash.com/p?w=828&q=70')
    expect(imageLoader({src:'/brand/logo.png',width:256})).toBe('/brand/logo.png?w=256')
    expect(parseVariantPath('nope','640.webp')).toBeNull()
  })
})

describe('registry and migration agree',()=>{
  it('IMAGE_PAGES is the list in private.image_page_valid (0014)',()=>{
    const sql=readFileSync('supabase/migrations/0014_images.sql','utf8')
    const m=/function private\.image_page_valid[\s\S]*?select p in \(([^)]*)\)/.exec(sql)!
    expect(m[1].split(',').map(s=>s.trim().replace(/'/g,''))).toEqual([...IMAGE_PAGES])
  })
  it('every section has a page, and every slot belongs to one',()=>{
    expect(Object.keys(SECTION_PAGE).sort()).toEqual(Object.keys(sectionLabels).sort())
    for(const d of slotDefs)expect(IMAGE_PAGES).toContain(SECTION_PAGE[d.section])
  })
})
