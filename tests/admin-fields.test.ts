import {beforeAll,beforeEach,afterAll,describe,expect,it,vi} from 'vitest'
// SECURITY-REVIEW.md F-01, F-02, F-03 — the original attacks, sent to the Server Actions themselves.
const req=vi.hoisted(()=>({cookies:[] as {name:string;value:string}[]}))
const flag=vi.hoisted(()=>({transcripts:false}))
vi.mock('next/headers',()=>({cookies:async()=>({getAll:()=>req.cookies,set:()=>{}}),headers:async()=>new Headers()}))
vi.mock('next/cache',()=>({updateTag:()=>{}}))
vi.mock('@/lib/config',async load=>({...await load<typeof import('@/lib/config')>(),get ASSISTANT_CAN_APPROVE_TRANSCRIPTS(){return flag.transcripts}}))
import * as admin from '@/app/actions/admin'
import * as coaching from '@/app/actions/coaching'
import * as contact from '@/app/actions/contact'
import * as media from '@/app/actions/media'
import {getLesson} from '@/lib/services/courses'
import {store} from '@/lib/services/store'
import {OWNER_ONLY,WRITABLE} from '@/lib/services/fields'
import {adminArgs,saveInput,type SaveName} from '@/lib/schemas/admin'
import type {Identity,Result} from '@/lib/types'

const pristine=structuredClone(store)
// The services wait 320 ms per call; these tests make hundreds.
beforeAll(()=>{vi.spyOn(globalThis,'setTimeout').mockImplementation(((fn:()=>void)=>{queueMicrotask(fn);return 0}) as unknown as typeof setTimeout)})
afterAll(()=>{vi.restoreAllMocks()})
beforeEach(()=>{Object.assign(store,structuredClone(pristine));flag.transcripts=false})

type Fn=(...a:never[])=>Promise<Result<unknown>>
/** Calls an action the way a hand-made POST does: any arguments, no types. */
async function as(id:Identity,fn:Fn,...args:unknown[]){
  req.cookies=[{name:'rts-review',value:id},...(id==='owner'||id==='assistant'?[{name:'rts-mfa',value:id}]:[])]
  return (fn as unknown as (...a:unknown[])=>Promise<Result<unknown>>)(...args)
}
const lesson=()=>store.lessons.find(l=>l.id==='l1')!,audio=()=>store.audio.find(a=>a.status==='published')!
const base=():Record<SaveName,{fn:Fn;args:(extra:object)=>unknown[]}>=>{
  const l=lesson(),c=store.categories[0],m=store.modules[0],t=store.tiers[0]
  return {
    saveAudio:{fn:admin.saveAudio,args:x=>[audio().id,{title:'T',...x}]},
    saveLesson:{fn:admin.saveLesson,args:x=>[{id:l.id,tierId:l.tierId,moduleId:l.moduleId,title:'T',summary:'S',...x}]},
    saveModule:{fn:admin.saveModule,args:x=>[{id:m.id,tierId:m.tierId,title:'T',sortOrder:1,...x}]},
    saveCategory:{fn:admin.saveCategory,args:x=>[{id:c.id,title:'T',slug:c.slug,description:'D',sortOrder:1,...x}]},
    setTierPrice:{fn:admin.setTierPrice,args:x=>[t.id,100,{name:'N',...x}]},
    savePage:{fn:admin.savePage,args:x=>['about',{title:'',body:'',seoTitle:'',seoDescription:'',...x}]},
    saveSiteSettings:{fn:admin.saveSiteSettings,args:x=>[{'Contact email':'',...x}]},
    saveCoachingSettings:{fn:coaching.saveCoachingSettings,args:x=>[{calLink:'',introMd:'',sessionLength:'',location:'',cancellationPolicy:'',...x}]},
  }
}
const saves=Object.keys(saveInput) as SaveName[]
const ownerSaves:SaveName[]=['setTierPrice','savePage','saveSiteSettings']
const sample:Record<string,unknown>={status:'archived',isPreview:false,pricePence:500}

describe('allow-lists', ()=>{
  it('match the schemas, and no save accepts an image, a transcript or a price it should not',()=>{
    for(const s of saves){
      expect([s,[...WRITABLE[s].owner].sort()]).toEqual([s,Object.keys(saveInput[s].shape).sort()])
      for(const f of WRITABLE[s].assistant)expect(WRITABLE[s].owner).toContain(f)
      for(const f of WRITABLE[s].assistant)expect(OWNER_ONLY as readonly string[]).not.toContain(f)
      for(const f of ['coverUrl','transcriptMd','transcriptStatus','slug'])if(!(s==='saveCategory'&&f==='slug'))expect(WRITABLE[s].owner).not.toContain(f)
    }
  })
})

describe('every save, called directly', ()=>{
  for(const s of saves)for(const f of OWNER_ONLY)it(`${s}: an assistant sending ${f} is refused and nothing changes`,async()=>{
    const before=JSON.stringify(store),r=await as('assistant',base()[s].fn,...base()[s].args({[f]:sample[f]??'x'}))
    expect(r.ok).toBe(false)
    if(!ownerSaves.includes(s))expect(r).toMatchObject({error:'forbidden',fieldErrors:{[f]:expect.any(String)}})
    expect(JSON.stringify(store)).toBe(before)
  })
  it.each(saves)('%s: works for the owner, with every owner field',async s=>{
    const extra=Object.fromEntries(WRITABLE[s].owner.filter(f=>f in sample).map(f=>[f,sample[f]]))
    expect(await as('owner',base()[s].fn,...base()[s].args(extra))).toMatchObject({ok:true})
  })
  it.each(saves.filter(s=>!ownerSaves.includes(s)))('%s: works for an assistant with ordinary fields',async s=>{
    expect(await as('assistant',base()[s].fn,...base()[s].args({}))).toMatchObject({ok:true})
  })
  it.each(ownerSaves)('%s: refuses an assistant altogether',async s=>{expect((await as('assistant',base()[s].fn,...base()[s].args({}))).ok).toBe(false)})
  it.each(saves)('%s: an unknown field is refused, even for the owner',async s=>{
    const before=JSON.stringify(store)
    for(const id of ['owner','assistant'] as const)expect((await as(id,base()[s].fn,...base()[s].args({surprise:1}))).ok).toBe(false)
    expect(JSON.stringify(store)).toBe(before)
  })
  it.each(saves)('%s: wrong types are refused without internal text',async s=>{
    for(const bad of [null,undefined,5,'x',[],{title:{x:1}}]){
      const args=base()[s].args({});args[args.length-1]=bad
      const r=await as('owner',base()[s].fn,...args)
      if(s==='setTierPrice'&&bad===undefined)continue // optional argument
      expect([s,bad,r.ok]).toEqual([s,bad,false])
      expect(r).toMatchObject({error:expect.stringMatching(/not valid/)})
    }
  })
})

describe('members and visitors', ()=>{
  const all:[string,Fn][]=[...Object.entries(admin),...Object.entries(media),['saveCoachingSettings',coaching.saveCoachingSettings],['setMessageStatus',contact.setMessageStatus]] as [string,Fn][]
  it('are refused by every admin action, whatever they send',async()=>{
    const before=JSON.stringify(store)
    for(const id of ['visitor','member','empty','u-abcdefgh12'] as Identity[])for(const [n,fn] of all){
      expect([id,n,(await as(id,fn)).ok]).toEqual([id,n,false])
      expect([id,n,(await as(id,fn,'a1','x','y')).ok]).toEqual([id,n,false])
    }
    for(const id of ['visitor','member'] as const)for(const s of saves)expect((await as(id,base()[s].fn,...base()[s].args({}))).ok).toBe(false)
    expect(JSON.stringify(store)).toBe(before)
  })
  it('every action with arguments has a schema',()=>{
    const noArgs=['getWorkspace','getDashboardStats','listImageSections']
    for(const [n] of all)if(!noArgs.includes(n))expect(Object.keys(adminArgs)).toContain(n)
  })
})

describe('the attacks in the report', ()=>{
  it('F-01.1 unapproved text on a live lesson',async()=>{
    const r=await as('assistant',admin.saveLesson,{...lesson(),transcriptStatus:'approved',transcriptMd:'INJECTED'})
    expect(r).toMatchObject({ok:false,error:'forbidden'})
    expect(JSON.stringify(await getLesson('tier-1',lesson().slug))).not.toContain('INJECTED')
  })
  it('F-01.2 making a paid lesson free',async()=>{
    const l=store.lessons.find(x=>!x.isPreview)!
    expect(await as('assistant',admin.saveLesson,{id:l.id,tierId:l.tierId,moduleId:l.moduleId,title:'T',summary:'S',isPreview:true})).toMatchObject({error:'forbidden'})
    expect(l.isPreview).toBe(false)
  })
  it('F-01.3 moving a live lesson out of its tier or module, or swapping its audio',async()=>{
    store.modules.push({id:'mx',tierId:'tier-2',title:'X',sortOrder:1,status:'published'})
    const before=JSON.stringify(lesson())
    for(const x of [{tierId:'tier-2',moduleId:'mx'},{moduleId:'m2'},{uploadKey:crypto.randomUUID(),durationSeconds:5},{durationSeconds:1}])
      expect(await as('assistant',admin.saveLesson,...base().saveLesson.args(x))).toMatchObject({ok:false,error:'forbidden'})
    expect((await as('owner',admin.saveLesson,...base().saveLesson.args({tierId:'tier-9'}))).ok).toBe(false)
    expect(JSON.stringify(lesson())).toBe(before)
    expect((await as('owner',admin.saveLesson,...base().saveLesson.args({moduleId:'m2'}))).ok).toBe(true)
  })
  it('F-01.4 hiding a category, or changing its address',async()=>{
    expect(await as('assistant',admin.saveCategory,{...store.categories[0],status:'archived'})).toMatchObject({error:'forbidden'})
    expect(await as('assistant',admin.saveCategory,...base().saveCategory.args({slug:'elsewhere'}))).toMatchObject({error:'forbidden'})
    expect(store.categories[0].status).toBe('published')
  })
  it('F-01.5 creating published modules, categories or lessons',async()=>{
    for(const [fn,x] of [[admin.saveModule,{id:'n1',tierId:'tier-1',title:'T',sortOrder:1}],[admin.saveCategory,{id:'n2',title:'T',slug:'n2',description:'',sortOrder:1}],[admin.saveLesson,{id:'n3',tierId:'tier-1',moduleId:'m1',title:'T',summary:''}]] as [Fn,object][]){
      expect(await as('assistant',fn,{...x,status:'published'})).toMatchObject({error:'forbidden'})
      expect((await as('assistant',fn,x)).ok).toBe(true)
    }
    for(const list of [store.modules,store.categories,store.lessons])expect(list.find(x=>/^n\d$/.test(x.id))?.status).toBe('draft')
    expect(store.lessons.find(x=>x.id==='n3')).toMatchObject({transcriptStatus:'none',isPreview:false})
  })
  it('setStatus and removal stay owner-only',async()=>{
    for(const [fn,...a] of [[admin.setStatus,'l1','draft'],[admin.removeAudio,audio().id]] as [Fn,...unknown[]][])expect((await as('assistant',fn,...a)).ok).toBe(false)
    expect(await as('owner',admin.setStatus,'l1','draft')).toMatchObject({ok:true})
  })
  it('F-03 covers: no role can set an image reference through a save',async()=>{
    for(const [id,e] of [['assistant','forbidden'],['owner',expect.stringMatching(/not valid/)]] as const)
      expect(await as(id,admin.saveAudio,audio().id,{coverUrl:'data:image/svg+xml,x'})).toMatchObject({ok:false,error:e})
    expect(audio().coverUrl).toBeUndefined()
  })
  it('F-03 moving live audio to another category',async()=>{
    const a=audio(),other=store.categories.find(c=>c.id!==a.categoryId)!.id
    expect(await as('assistant',admin.saveAudio,a.id,{categoryId:other})).toMatchObject({error:'forbidden'})
    expect((await as('owner',admin.saveAudio,a.id,{categoryId:'none'})).ok).toBe(false)
    expect((await as('owner',admin.saveAudio,a.id,{categoryId:other})).ok).toBe(true)
  })
})

describe('F-02 transcripts of live content', ()=>{
  const actions:[string,(id:string)=>[Fn,...unknown[]]][]=[
    ['replace or unapprove',id=>[admin.saveTranscript,id,'x']],['delete the text',id=>[admin.saveTranscript,id,'']],
    ['approve',id=>[admin.approveTranscript,id,'x']],['regenerate',id=>[admin.regenerateTranscript,id]],
  ]
  for(const [name,call] of actions)it(`${name}: refused for an assistant on live audio and lessons, allowed for the owner`,async()=>{
    for(const x of [audio(),lesson()]){
      const was=JSON.stringify(x),[fn,...a]=call(x.id)
      expect(await as('assistant',fn,...a)).toMatchObject({ok:false,error:'forbidden'})
      expect(JSON.stringify(x)).toBe(was)
      for(const id of ['member','visitor'] as const)expect((await as(id,fn,...a)).ok).toBe(false)
      expect((await as('owner',fn,...a)).ok).toBe(true)
    }
  })
  it('an assistant can work on drafts',async()=>{
    const d=store.audio.find(a=>a.status==='draft')!
    for(const [,call] of actions){const [fn,...a]=call(d.id);expect((await as('assistant',fn,...a)).ok).toBe(true)}
  })
  it('the flag lets assistants in, and nobody else',async()=>{
    flag.transcripts=true
    expect((await as('assistant',admin.approveTranscript,audio().id,'x')).ok).toBe(true)
    expect((await as('member',admin.approveTranscript,audio().id,'x')).ok).toBe(false)
  })
})

// Sprint 4.5 re-read R-01 — a new lesson's slug is its id, so a draft could reuse a live lesson's slug in the same
// tier. After `reorder` put it first, `getLesson` found the draft and the live page answered "not found".
describe('R-01 lesson slugs are unique within a tier',()=>{
  const live=()=>store.lessons.find(l=>l.status==='published')!
  it('a new lesson cannot take the slug of a lesson in the same tier, for anyone',async()=>{
    for(const who of ['assistant','owner'] as const){
      const l=live(),n=store.lessons.length
      const r=await as(who,admin.saveLesson,{id:l.slug,tierId:l.tierId,moduleId:l.moduleId,title:'x',summary:''})
      expect(r.ok).toBe(false)
      expect(store.lessons.length).toBe(n)
    }
  })
  it('a lesson cannot move into a tier where its slug is taken',async()=>{
    const l=live(),other=store.lessons.find(x=>x.id!==l.id&&x.status==='draft')!
    other.slug=l.slug;other.tierId='tier-2'
    const m=store.modules.find(x=>x.tierId===l.tierId)!
    const r=await as('owner',admin.saveLesson,{id:other.id,tierId:l.tierId,moduleId:m.id,title:'x',summary:''})
    expect(r.ok).toBe(false)
    expect(other.tierId).toBe('tier-2')
  })
  it('a visitor still gets the live lesson when a draft with the same slug sorts first',async()=>{
    const l=live()
    store.lessons.unshift({...l,id:'shadow',status:'draft',title:'shadow'})
    req.cookies=[]
    const r=await getLesson(l.tierId,l.slug)
    expect(r.ok&&r.data?.id).toBe(l.id)
  })
})
