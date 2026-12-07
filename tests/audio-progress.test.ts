import {afterAll,beforeAll,beforeEach,describe,expect,it,vi} from 'vitest'
// PLAN.md Sprint 5.10 — free-audio progress (B3c, S3.P2). A member's own position is stored under the same rule as
// playback (published track in a published category), with the same progress limit; the beacon route carries it too.
const req=vi.hoisted(()=>({cookies:[] as {name:string;value:string}[],headers:new Headers()}))
vi.mock('next/headers',()=>({cookies:async()=>({getAll:()=>req.cookies,set:()=>{}}),headers:async()=>req.headers}))
import {POST} from '@/app/api/progress/route'
import {runWith,store} from '@/lib/services/store'
import {LIMITS,resetRateLimits} from '@/lib/rate-limit'
import * as member from '@/lib/services/member'
import type {Identity} from '@/lib/types'

const pristine=structuredClone(store)
beforeAll(()=>{vi.spyOn(globalThis,'setTimeout').mockImplementation(((fn:()=>void)=>{queueMicrotask(fn);return 0}) as unknown as typeof setTimeout)})
afterAll(()=>{vi.restoreAllMocks()})
beforeEach(()=>{Object.assign(store,structuredClone(pristine));resetRateLimits();req.cookies=[];req.headers=new Headers()})

const as=<T,>(id:Identity,fn:()=>Promise<T>)=>runWith({cookies:{'rts-review':id},mockError:false,writes:[]},fn)
const beacon=(body:unknown)=>{
  const headers=new Headers({'content-type':'application/json'})
  return new Request('http://localhost/api/progress',{method:'POST',body:JSON.stringify(body),headers})
}
const track=()=>store.audio.find(a=>a.status==='published'&&store.categories.find(c=>c.id===a.categoryId)?.status==='published')!
const draft=()=>store.audio.find(a=>a.status==='draft'||store.categories.find(c=>c.id===a.categoryId)?.status==='draft')!

describe('saveAudioProgress',()=>{
  it('stores a position on published free audio',async()=>{
    const a=track()
    expect((await as('member',()=>member.saveAudioProgress(a.id,42.5,false))).ok).toBe(true)
    expect(store.audioProgress[`member:${a.id}`]).toBe(42.5)
  })
  it('marks completion when the track ends',async()=>{
    const a=track()
    expect((await as('member',()=>member.saveAudioProgress(a.id,300,true))).ok).toBe(true)
    expect(store.audioCompleted[`member:${a.id}`]).toBe(true)
  })
  it('a draft track or a draft category stores nothing',async()=>{
    const a=draft(),before=JSON.stringify(store.audioProgress)
    expect((await as('member',()=>member.saveAudioProgress(a.id,30,false))).ok).toBe(false)
    expect(JSON.stringify(store.audioProgress)).toBe(before)
  })
  it('a visitor stores nothing',async()=>{
    const before=JSON.stringify(store.audioProgress)
    await as('visitor',()=>member.saveAudioProgress(track().id,30,false))
    expect(JSON.stringify(store.audioProgress)).toBe(before)
  })
  it(`shares the progress limit (${LIMITS.progress.max} a minute)`,async()=>{
    const a=track()
    for(let n=0;n<LIMITS.progress.max;n++)expect((await as('member',()=>member.saveAudioProgress(a.id,n,false))).ok).toBe(true)
    expect((await as('member',()=>member.saveAudioProgress(a.id,999,false))).ok).toBe(false)
  })
})

describe('continue listening',()=>{
  it('offers free audio when no lesson is in progress',async()=>{
    const a=track()
    await as('empty',()=>member.saveAudioProgress(a.id,42,false))
    const r=await as('empty',()=>member.getContinueListening())
    expect(r.ok&&r.data).toMatchObject({kind:'audio',audioSlug:a.slug,positionSeconds:42,durationSeconds:a.durationSeconds})
  })
})

describe('POST /api/progress — free audio',()=>{
  it('stores a valid beacon for playable audio',async()=>{
    req.cookies=[{name:'rts-review',value:'member'}]
    const a=track()
    expect((await POST(beacon({audioId:a.id,positionSeconds:42.5,completed:true}))).status).toBe(204)
    expect(store.audioProgress[`member:${a.id}`]).toBe(42.5)
    expect(store.audioCompleted[`member:${a.id}`]).toBe(true)
  })
  it('refuses a body with both a lesson and an audio id',async()=>{
    req.cookies=[{name:'rts-review',value:'member'}]
    expect((await POST(beacon({lessonId:'l1',audioId:track().id,positionSeconds:5}))).status).toBe(400)
  })
  it('an unknown audio id stores nothing',async()=>{
    req.cookies=[{name:'rts-review',value:'member'}]
    const before=JSON.stringify(store.audioProgress)
    expect((await POST(beacon({audioId:'no-such-track',positionSeconds:5}))).status).toBe(400)
    expect(JSON.stringify(store.audioProgress)).toBe(before)
  })
})
