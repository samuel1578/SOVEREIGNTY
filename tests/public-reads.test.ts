import {afterAll,beforeAll,beforeEach,describe,expect,it,vi} from 'vitest'
import {as} from './helpers'
// SECURITY-REVIEW.md F-18 and F-02 follow-up — what leaves the server on a public read.
vi.mock('next/cache',()=>({cacheLife:()=>{},cacheTag:()=>{},updateTag:()=>{}}))
import * as admin from '@/lib/services/admin'
import * as audio from '@/lib/services/audio'
import * as courses from '@/lib/services/courses'
import * as member from '@/lib/services/member'
import {getPublicCatalogue,getPublicTiers} from '@/lib/services/public'
import {store} from '@/lib/services/store'
import sitemap from '@/app/sitemap'
import {makeRoute,staticParams} from '@/components/route-view'
import type {ContentStatus,Identity,Result} from '@/lib/types'

const pristine=structuredClone(store)
// The services wait 320 ms per call; these tests make hundreds.
beforeAll(()=>{vi.spyOn(globalThis,'setTimeout').mockImplementation(((fn:()=>void)=>{queueMicrotask(fn);return 0}) as unknown as typeof setTimeout)})
afterAll(()=>{vi.restoreAllMocks()})
beforeEach(()=>{
  Object.assign(store,structuredClone(pristine))
  store.tiers[0].name='SECRET-TIER';store.tiers[0].tagline='SECRET-TAG'
  store.modules.find(m=>m.id==='m1')!.title='SECRET-MODULE'
  Object.assign(lesson(),{title:'SECRET-LESSON',summary:'SECRET-SUMMARY',transcriptMd:'APPROVED'})
  store.progress['member:l1']=20
})
const lesson=()=>store.lessons.find(l=>l.id==='l1')!
const liveAudio=()=>store.audio.find(a=>a.slug==='trial-audio')!
const ok=<T,>(r:Result<T>):T=>{if(!r.ok)throw Error(r.error);return r.data}
const props={params:Promise.resolve({tier:'tier-1'})}
/** Everything a page, the sitemap, the metadata or the listen pages can read. */
async function publicReads(id:Identity){
  const reads=await as(id,()=>Promise.all([courses.listTiers(),courses.getTier('tier-1'),courses.listModules('tier-1'),courses.listLessons('tier-1'),courses.getLesson('tier-1','trial-lesson'),
    audio.listAudio(),audio.listCategories(),audio.getAudio('trial-audio'),member.getLibrary(),member.getContinueListening()]))
  const cached=await Promise.all([getPublicTiers(),getPublicCatalogue(),sitemap(),staticParams('courses/[tier]')])
  const meta=await makeRoute('courses/[tier]').metadata(props)
  return JSON.stringify([reads,cached])+JSON.stringify({title:meta.title,description:meta.description,og:meta.openGraph?.title})
}
const plays=async(id:Identity)=>(await as(id,()=>audio.getPlaybackUrl({kind:'lesson',id:'l1'}))).ok
const people:Identity[]=['visitor','empty','member','assistant','owner']
const hidden:ContentStatus[]=['draft','archived']

describe('F-18 public reads', ()=>{
  it('show published content (so the checks below mean something)',async()=>{
    const all=await publicReads('visitor')
    for(const s of ['SECRET-TIER','SECRET-TAG','SECRET-MODULE','SECRET-LESSON','SECRET-SUMMARY','APPROVED','courses/tier-1','trial-audio'])expect(all).toContain(s)
    expect(await plays('visitor')).toBe(true)
  },20000)
  for(const status of hidden)for(const id of people){
    it(`lesson ${status}: hidden from ${id}`,async()=>{
      lesson().status=status
      const all=await publicReads(id)
      for(const s of ['SECRET-LESSON','SECRET-SUMMARY','trial-lesson'])expect(all).not.toContain(s)
      expect(await plays(id)).toBe(id==='assistant'||id==='owner')
    },20000)
    it(`module ${status}: it and its lessons are hidden from ${id}`,async()=>{
      store.modules.find(m=>m.id==='m1')!.status=status
      const all=await publicReads(id)
      for(const s of ['SECRET-MODULE','SECRET-LESSON','SECRET-SUMMARY'])expect(all).not.toContain(s)
      expect(await plays(id)).toBe(id==='assistant'||id==='owner')
    },20000)
    if(!(status==='archived'&&id==='member'))it(`tier ${status}: it and everything in it is hidden from ${id}`,async()=>{
      store.tiers[0].status=status
      const all=await publicReads(id)
      for(const s of ['SECRET-','courses/tier-1','"tier-1"'])expect(all).not.toContain(s)
      expect(await plays(id)).toBe(id==='assistant'||id==='owner')
    },20000)
  }
  it('tier archived: a member who owns it keeps it, and the cached public pages still hide it',async()=>{
    store.tiers[0].status='archived'
    expect(ok(await as('member',()=>member.getLibrary())).map(t=>t.id)).toEqual(['tier-1'])
    expect(ok(await as('member',()=>courses.getLesson('tier-1','trial-lesson')))?.title).toBe('SECRET-LESSON')
    expect(await plays('member')).toBe(true)
    expect(JSON.stringify([await getPublicTiers(),await sitemap()])).not.toContain('tier-1')
  },20000)
  it('counts leave hidden lessons out',async()=>{
    store.lessons.push({...lesson(),id:'d',slug:'d',status:'draft',durationSeconds:9999})
    const shown=store.lessons.filter(l=>l.status==='published'&&l.tierId==='tier-1')
    expect(ok(await as('visitor',()=>courses.getTier('tier-1')))).toMatchObject({lessonCount:shown.length,totalSeconds:shown.reduce((n,l)=>n+l.durationSeconds,0)})
  })
  it('a lesson whose module does not exist, or belongs to another tier, is hidden',async()=>{
    for(const l of store.lessons.filter(l=>l.status==='published'))l.moduleId='none'
    expect(ok(await as('visitor',()=>courses.listLessons('tier-1')))).toEqual([])
    lesson().moduleId='m1';store.modules.find(m=>m.id==='m1')!.tierId='tier-2'
    expect(ok(await as('visitor',()=>courses.listLessons('tier-1'))).map(l=>l.id)).not.toContain(lesson().id)
  })
  it.each(hidden)('audio %s: hidden from the listen pages, sitemap and playback',async status=>{
    Object.assign(liveAudio(),{status,title:'SECRET-AUDIO'})
    expect(await publicReads('visitor')).not.toMatch(/SECRET-AUDIO|trial-audio/)
    expect((await as('visitor',()=>audio.getPlaybackUrl({kind:'audio',id:'a1'}))).ok).toBe(false)
  },20000)
  it.each(['owner','assistant'] as const)('the admin still shows everything to the %s',async id=>{
    store.tiers[0].status='draft';store.modules.find(m=>m.id==='m1')!.status='archived';lesson().status='draft'
    const w=JSON.stringify(ok(await as(id,()=>admin.getWorkspace())))
    for(const s of ['SECRET-TIER','SECRET-MODULE','SECRET-LESSON'])expect(w).toContain(s)
  })
})

describe('F-02 a live transcript stays live while it is edited', ()=>{
  const kinds=[['lesson',lesson,async()=>ok(await as('visitor',()=>courses.getLesson('tier-1','trial-lesson')))],['audio',liveAudio,async()=>ok(await as('visitor',()=>audio.getAudio('trial-audio')))]] as const
  for(const [kind,item,read] of kinds)describe(kind,()=>{
    beforeEach(()=>{Object.assign(item(),{transcriptMd:'APPROVED',transcriptStatus:'approved'})})
    const edit=(md:string,id:Identity='owner')=>as(id,()=>admin.saveTranscript(item().id,md))
    it('editing changes only the draft',async()=>{
      const before=await read();ok(await edit('DRAFT'))
      expect(item()).toMatchObject({transcriptMd:'APPROVED',transcriptDraftMd:'DRAFT',transcriptStatus:'draft'})
      expect(await read()).toEqual(before)
      expect(before).toMatchObject({transcriptMd:'APPROVED',transcriptStatus:'approved'})
    })
    it('emptying or regenerating the draft leaves the live text alone',async()=>{
      ok(await edit(''));expect((await read())?.transcriptMd).toBe('APPROVED')
      ok(await as('owner',()=>admin.regenerateTranscript(item().id)));expect((await read())?.transcriptMd).toBe('APPROVED')
      expect((await as('owner',()=>admin.approveTranscript(item().id,' '))).ok).toBe(false);expect((await read())?.transcriptMd).toBe('APPROVED')
    })
    it('approving puts the draft live and clears it',async()=>{
      ok(await edit('DRAFT'));ok(await as('owner',()=>admin.approveTranscript(item().id,'DRAFT')))
      expect((await read())?.transcriptMd).toBe('DRAFT')
      expect(item().transcriptDraftMd).toBeUndefined();expect(item().transcriptStatus).toBe('approved')
    })
    it('an assistant is refused on live content, and can draft and approve while it is not live',async()=>{
      for(const fn of [()=>admin.saveTranscript(item().id,'X'),()=>admin.approveTranscript(item().id,'X'),()=>admin.regenerateTranscript(item().id)] as (()=>Promise<Result<unknown>>)[])expect(await as('assistant',fn)).toMatchObject({ok:false,error:'forbidden'})
      expect(item()).toMatchObject({transcriptMd:'APPROVED',transcriptStatus:'approved'});expect(item().transcriptDraftMd).toBeUndefined()
      item().status='draft';ok(await edit('X','assistant'));ok(await as('assistant',()=>admin.approveTranscript(item().id,'X')));expect(item().transcriptMd).toBe('X')
    })
    it('draft text never leaves on any public read, before a first approval either',async()=>{
      ok(await edit('DRAFT-TEXT'))
      for(const id of people)expect(await publicReads(id)).not.toMatch(/DRAFT-TEXT|transcriptDraftMd/)
      delete item().transcriptMd
      expect(await publicReads('member')).not.toMatch(/DRAFT-TEXT|transcriptDraftMd/)
      expect((await read())?.transcriptMd).toBeUndefined()
      expect((await read())?.transcriptStatus).toBe('none')
    },30000)
  })
  it('includeDrafts gives draft text to staff only',async()=>{
    ok(await as('owner',()=>admin.saveTranscript('a1','DRAFT-TEXT')))
    const list=async(id:Identity)=>JSON.stringify(await as(id,()=>audio.listAudio({includeDrafts:true})))
    expect(await list('assistant')).toContain('DRAFT-TEXT')
    for(const id of ['visitor','member'] as const)expect(await list(id)).not.toContain('DRAFT-TEXT')
  })
  it('replacing the audio of a live lesson keeps the approved text until a new one is approved',async()=>{
    const {id,tierId,moduleId,title,summary}=lesson()
    ok(await as('owner',()=>admin.saveLesson({id,tierId,moduleId,title,summary,uploadKey:crypto.randomUUID(),durationSeconds:70})))
    const read=async()=>ok(await as('visitor',()=>courses.getLesson('tier-1','trial-lesson')))
    expect(lesson().transcriptStatus).toBe('processing');expect((await read())?.transcriptMd).toBe('APPROVED')
    ok(await as('owner',()=>admin.approveTranscript('l1','NEW')));expect((await read())?.transcriptMd).toBe('NEW')
  })
  it('paid text stays behind the entitlement',async()=>{
    lesson().isPreview=false
    const text=async(id:Identity)=>ok(await as(id,()=>courses.getLesson('tier-1','trial-lesson')))?.transcriptMd
    expect([await text('visitor'),await text('empty'),await text('member')]).toEqual([undefined,undefined,'APPROVED'])
    expect(JSON.stringify(await as('member',()=>courses.listLessons('tier-1')))).not.toContain('APPROVED')
  })
  it('an old approved text does not let new audio be published',async()=>{
    lesson().status='draft';lesson().transcriptStatus='processing'
    expect((await as('owner',()=>admin.setStatus('l1','published'))).ok).toBe(false)
  })
})
