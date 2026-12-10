import {afterAll,beforeAll,describe,expect,it,vi} from 'vitest'
// Gate 1 B1 — one server action per page (lib/services/pages.ts). Each aggregate is the existing per-item services run
// together, so it must return exactly what they return for the same caller: a visitor sees a preview lesson's text but
// not a paid one's, an owner sees their tier's lessons, and a tier they don't own stays locked. Mock store (D6).
vi.mock('next/headers',()=>({cookies:async()=>({getAll:()=>[],set:()=>{}}),headers:async()=>new Headers()}))
import {runWith,store} from '@/lib/services/store'
import {learnPage,tierPage,libraryPage,accountPage,tierGrid} from '@/lib/services/pages'
import * as courses from '@/lib/services/courses'
import * as member from '@/lib/services/member'
import {getSession} from '@/lib/services/auth'
import {lessonVisible} from '@/lib/services/visibility'
import type {Identity,Result} from '@/lib/types'

const pristine=structuredClone(store)
beforeAll(()=>{
  vi.spyOn(globalThis,'setTimeout').mockImplementation(((fn:()=>void)=>{queueMicrotask(fn);return 0}) as unknown as typeof setTimeout)
  // Fixtures: a paid lesson with approved text in tier-1 (owned by `member`) and in tier-2 (owned by no one).
  const lesson=(id:string,tierId:string,moduleId:string,slug:string)=>({id,slug,tierId,moduleId,title:'Paid',summary:'',durationSeconds:300,isPreview:false,
    status:'published' as const,transcriptStatus:'approved' as const,transcriptMd:'Paid text '+id,sortOrder:9})
  store.modules.push({id:'m-t2',tierId:'tier-2',title:'Module',sortOrder:1,status:'published'})
  store.lessons.push(lesson('l-paid-1','tier-1','m1','paid-one'),lesson('l-paid-2','tier-2','m-t2','paid-two'))
})
afterAll(()=>{Object.assign(store,structuredClone(pristine));vi.restoreAllMocks()})
const as=<T,>(id:Identity,fn:()=>Promise<T>)=>runWith({cookies:{'rts-review':id},mockError:false,writes:[]},fn)
const data=<T,>(r:Result<T>)=>{if(!r.ok)throw new Error(r.error);return r.data}

// The mock catalogue: `member` owns tier-1 (store.access), `empty` owns nothing.
const visible=(tier:string)=>store.lessons.filter(l=>l.tierId===tier&&lessonVisible(l))
const preview=(tier:string)=>visible(tier).find(l=>l.isPreview)!
const paid=(tier:string)=>visible(tier).find(l=>!l.isPreview&&l.transcriptStatus==='approved')??visible(tier).find(l=>!l.isPreview)!
const approved=(tier:string)=>visible(tier).find(l=>!l.isPreview&&l.transcriptStatus==='approved'&&l.transcriptMd)

describe('learnPage',()=>{
  it('a visitor gets the preview lesson with its text, and a paid lesson without its text, locked',async()=>{
    const pv=preview('tier-1'),pd=paid('tier-1')
    const a=data(await as('visitor',()=>learnPage('tier-1',pv.slug)))
    expect(a.owned).toBe(false)
    expect(a.lesson?.id).toBe(pv.id)
    if(pv.transcriptStatus==='approved'&&pv.transcriptMd)expect(a.lesson?.transcriptMd).toBe(pv.transcriptMd)
    const b=data(await as('visitor',()=>learnPage('tier-1',pd.slug)))
    expect(b.lesson?.id).toBe(pd.id)
    expect(b.owned).toBe(false)
    expect(b.lesson?.transcriptMd).toBeUndefined()
  })
  it('an owner gets their tier: owned, and a paid lesson with its approved text',async()=>{
    const l=approved('tier-1')
    expect(l,'the mock catalogue has an approved paid lesson in tier-1').toBeTruthy()
    const r=data(await as('member',()=>learnPage('tier-1',l!.slug)))
    expect(r.owned).toBe(true)
    expect(r.lesson?.transcriptMd).toBe(l!.transcriptMd)
    expect(r.progress).toHaveLength(r.lessons.length)
  })
  it('a tier the member does not own stays locked: not owned, no paid text',async()=>{
    const pd=paid('tier-2')
    const r=data(await as('member',()=>learnPage('tier-2',pd.slug)))
    expect(r.lesson?.id,'the paid lesson is listed (outline), only its text is withheld').toBe(pd.id)
    expect(r.owned).toBe(false)
    expect(r.lesson?.transcriptMd).toBeUndefined()
    const e=data(await as('empty',()=>learnPage('tier-1',paid('tier-1').slug)))
    expect(e.owned).toBe(false)
    expect(e.lesson?.transcriptMd).toBeUndefined()
  })
  it('an unknown lesson or tier is null, not an error',async()=>{
    expect(data(await as('member',()=>learnPage('tier-1','no-such-lesson'))).lesson).toBeNull()
    expect(data(await as('member',()=>learnPage('tier-9','x'))).tier).toBeNull()
  })
  it.each(['visitor','empty','member'] as Identity[])('returns exactly what the separate actions return (%s)',async id=>{
    const pd=paid('tier-1')
    const one=data(await as(id,()=>learnPage('tier-1',pd.slug)))
    const parts=await as(id,async()=>({
      tier:data(await courses.getTier('tier-1')),lesson:data(await courses.getLesson('tier-1',pd.slug)),
      modules:data(await courses.listModules('tier-1')),lessons:data(await courses.listLessons('tier-1')),owned:data(await member.getEntitlement('tier-1')),
    }))
    expect(one).toMatchObject(parts)
  })
})

describe('tierPage',()=>{
  it('owner: owned with progress; visitor and non-owner: not owned and no progress',async()=>{
    const m=data(await as('member',()=>tierPage('tier-1')))
    expect(m.owned).toBe(true)
    expect(m.progress).toHaveLength(m.lessons.length)
    for(const id of ['visitor','empty'] as Identity[]){
      const r=data(await as(id,()=>tierPage('tier-1')))
      expect(r.owned,id).toBe(false)
      expect(r.progress,id).toEqual([])
    }
  })
  it.each(['visitor','member'] as Identity[])('the tier, outline and other tiers match the separate actions (%s)',async id=>{
    const one=data(await as(id,()=>tierPage('tier-2')))
    const parts=await as(id,async()=>({tier:data(await courses.getTier('tier-2')),modules:data(await courses.listModules('tier-2')),lessons:data(await courses.listLessons('tier-2')),
      owned:data(await member.getEntitlement('tier-2')),others:{tiers:data(await courses.listTiers()),library:data(await member.getLibrary())}}))
    expect(one).toMatchObject(parts)
    expect(data(await as(id,()=>tierGrid()))).toEqual(parts.others)
  })
})

describe('libraryPage and accountPage',()=>{
  it('a visitor gets nothing of a member\'s',async()=>{
    const r=data(await as('visitor',()=>libraryPage()))
    expect(r.session).toBeFalsy()
    expect(r.library).toEqual([])
    expect(r.resume).toBeNull()
    expect(r.outlines).toEqual({})
    expect(data(await as('visitor',()=>accountPage())).purchases).toEqual([])
  })
  it('a member gets their library with an outline per owned tier, in step with the separate actions',async()=>{
    const r=data(await as('member',()=>libraryPage()))
    const parts=await as('member',async()=>({session:data(await getSession()),library:data(await member.getLibrary()),resume:data(await member.getContinueListening())}))
    expect(r).toMatchObject(parts)
    expect(Object.keys(r.outlines).sort()).toEqual(r.library.map(t=>t.key).sort())
    for(const t of r.library){
      const o=r.outlines[t.key]
      expect(o.progress).toHaveLength(o.lessons.filter(l=>l.status==='published').length)
    }
    if(r.resume?.kind==='lesson')expect(r.resumeLesson?.slug).toBe(r.resume.lessonSlug)
  })
})
