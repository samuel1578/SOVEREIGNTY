import {afterAll,beforeAll,beforeEach,describe,expect,it,vi} from 'vitest'
// SECURITY-REVIEW.md F-14 (PLAN.md Sprint 5.1) — the progress route reads no more than its cap and checks the session
// first; saveProgress checks the lesson; sign-up, contact and progress are rate-limited; the limiter's memory is capped.
const req=vi.hoisted(()=>({cookies:[] as {name:string;value:string}[],headers:new Headers()}))
vi.mock('next/headers',()=>({cookies:async()=>({getAll:()=>req.cookies,set:()=>{}}),headers:async()=>req.headers}))
import {POST} from '@/app/api/progress/route'
import {runWith,store} from '@/lib/services/store'
import {clientAddress} from '@/lib/services/request'
import {LIMITS,MAX_KEYS,hit,limitKey,rateLimitKeys,resetRateLimits} from '@/lib/rate-limit'
import {copy} from '@/lib/copy'
import {TOPICS} from '@/lib/contact'
import * as member from '@/lib/services/member'
import * as onboarding from '@/lib/services/onboarding'
import * as contact from '@/lib/services/contact'
import type {Identity} from '@/lib/types'

const pristine=structuredClone(store)
beforeAll(()=>{vi.spyOn(globalThis,'setTimeout').mockImplementation(((fn:()=>void)=>{queueMicrotask(fn);return 0}) as unknown as typeof setTimeout)})
afterAll(()=>{vi.restoreAllMocks()})
beforeEach(()=>{Object.assign(store,structuredClone(pristine));resetRateLimits();req.cookies=[];req.headers=new Headers()})

const signIn=(id:Identity)=>{req.cookies=[{name:'rts-review',value:id}]}
/** A request whose body is `chunks`, counting how many were pulled. Optionally without Content-Length. */
function beacon(chunks:string[],length?:number){
  const read={pulls:0}
  let i=0
  const body=new ReadableStream<Uint8Array>({pull(c){read.pulls++;if(i<chunks.length)c.enqueue(new TextEncoder().encode(chunks[i++]));else c.close()}},{highWaterMark:0})
  const headers=new Headers({'content-type':'application/json'})
  if(length!==undefined)headers.set('content-length',String(length))
  return {request:new Request('http://localhost/api/progress',{method:'POST',body,headers,duplex:'half'} as RequestInit),read}
}
const json=(v:unknown)=>JSON.stringify(v)
const as=<T,>(id:Identity,fn:()=>Promise<T>,ip:string|null='203.0.113.7')=>runWith({cookies:{'rts-review':id},mockError:false,writes:[],ip:ip??undefined},fn)
const TOO_MANY=copy('error.tooMany')

describe('F-14 — POST /api/progress',()=>{
  it('checks the session before reading the body',async()=>{
    const {request,read}=beacon([json({lessonId:'l1',positionSeconds:5})])
    expect((await POST(request)).status).toBe(401)
    expect(read.pulls).toBe(0)
  })
  it('refuses a declared oversized body with 413 without reading it',async()=>{
    signIn('member')
    const {request,read}=beacon(['x'.repeat(2048)],2048)
    expect((await POST(request)).status).toBe(413)
    expect(read.pulls).toBe(0)
  })
  it('stops reading an undeclared oversized body at the cap',async()=>{
    signIn('member')
    const chunks=Array.from({length:50},()=>'x'.repeat(512))
    const {request,read}=beacon(chunks)
    expect((await POST(request)).status).toBe(413)
    expect(read.pulls).toBeLessThan(10)
  })
  it.each([['not JSON','{'],['wrong type',json({lessonId:'l1',positionSeconds:'5'})],['unknown field',json({lessonId:'l1',positionSeconds:5,memberId:'owner'})],['negative position',json({lessonId:'l1',positionSeconds:-1})]])
  ('refuses %s with 400',async(_,text)=>{
    signIn('member')
    expect((await POST(beacon([text]).request)).status).toBe(400)
    expect(store.progress['member:l1']).toBe(pristine.progress['member:l1'])
  })
  it('stores a valid beacon for a lesson the member may play',async()=>{
    signIn('member')
    expect((await POST(beacon([json({lessonId:'l1',positionSeconds:42.5,completed:true})]).request)).status).toBe(204)
    expect(store.progress['member:l1']).toBe(42.5)
    expect(store.completed['member:l1']).toBe(true)
  })
  it('an unknown lesson id stores nothing',async()=>{
    signIn('member')
    const before=json(store.progress)
    expect((await POST(beacon([json({lessonId:'no-such-lesson',positionSeconds:5})]).request)).status).toBe(400)
    expect(json(store.progress)).toBe(before)
  })
})

describe('F-14 — saveProgress checks the lesson',()=>{
  it.each([['unknown','no-such-lesson'],['draft','l2']])('a %s lesson stores nothing',async(_,id)=>{
    const before=json(store.progress)
    expect((await as('member',()=>member.saveProgress(id,30,false))).ok).toBe(false)
    expect(json(store.progress)).toBe(before)
  })
  it('a paid lesson the member does not own stores nothing; a preview does',async()=>{
    const paid=store.lessons.find(l=>l.status==='published'&&!l.isPreview)!
    expect((await as('empty',()=>member.saveProgress(paid.id,30,false))).ok).toBe(false)
    expect(store.progress[`empty:${paid.id}`]).toBeUndefined()
    expect((await as('empty',()=>member.saveProgress('l1',30,false))).ok).toBe(true)
    expect(store.progress['empty:l1']).toBe(30)
  })
  it('a visitor stores nothing',async()=>{
    const before=json(store.progress)
    await as('visitor',()=>member.saveProgress('l1',30,false))
    expect(json(store.progress)).toBe(before)
  })
})

describe('F-14 — rate limits',()=>{
  it(`sign-up: ${LIMITS.signUp.max} per window per caller, then the site's message`,async()=>{
    const go=(n:number,ip?:string)=>as('visitor',()=>onboarding.startSignUp({name:'Sam',email:`rl${n}@example.org`,terms:true,answers:{marketing:false}}),ip)
    for(let n=0;n<LIMITS.signUp.max;n++)expect((await go(n)).ok).toBe(true)
    expect(await go(99)).toEqual({ok:false,error:TOO_MANY})
    expect((await go(100,'198.51.100.1')).ok).toBe(true)
  })
  it('sign-up: invalid details do not use up an attempt',async()=>{
    for(let n=0;n<LIMITS.signUp.max+3;n++)await as('visitor',()=>onboarding.startSignUp({name:'',email:'x',terms:true,answers:{marketing:false}}))
    expect((await as('visitor',()=>onboarding.startSignUp({name:'Sam',email:'fresh@example.org',terms:true,answers:{marketing:false}}))).ok).toBe(true)
  })
  it(`contact: ${LIMITS.contact.max} per window per caller`,async()=>{
    const send=()=>as('visitor',()=>contact.sendContactMessage({name:'Sam',email:'sam@example.org',topic:TOPICS[0],message:'Hello, a question about the course.'}))
    for(let n=0;n<LIMITS.contact.max;n++)expect((await send()).ok).toBe(true)
    const count=store.messages.length
    expect(await send()).toEqual({ok:false,error:TOO_MANY})
    expect(store.messages.length).toBe(count)
  })
  it(`progress: ${LIMITS.progress.max} per window per member`,async()=>{
    for(let n=0;n<LIMITS.progress.max;n++)expect((await as('member',()=>member.saveProgress('l1',n,false))).ok).toBe(true)
    expect(await as('member',()=>member.saveProgress('l1',999,false))).toEqual({ok:false,error:TOO_MANY})
    expect(store.progress['member:l1']).toBe(LIMITS.progress.max-1)
  })
  it('sign-up with no client address: different emails do not share a count',async()=>{
    for(let n=0;n<LIMITS.signUp.max*2;n++)
      expect((await as('visitor',()=>onboarding.startSignUp({name:'Sam',email:`noaddr${n}@example.org`,terms:true,answers:{marketing:false}}),null)).ok).toBe(true)
  })
  it(`sign-up: the same email is limited to ${LIMITS.signUpEmail.max} even when the address changes`,async()=>{
    const go=(n:number)=>as('visitor',()=>onboarding.startSignUp({name:'Sam',email:n%2?'Same@Example.org':'same@example.org',terms:true,answers:{marketing:false}}),`198.51.100.${n}`)
    for(let n=0;n<LIMITS.signUpEmail.max;n++)expect((await go(n)).ok).toBe(true)
    expect(await go(50)).toEqual({ok:false,error:TOO_MANY})
    expect((await as('visitor',()=>onboarding.startSignUp({name:'Sam',email:'other@example.org',terms:true,answers:{marketing:false}}),'198.51.100.51')).ok).toBe(true)
  })
  it('contact with no client address: different emails do not share a count',async()=>{
    for(let n=0;n<LIMITS.contact.max*2;n++)
      expect((await as('visitor',()=>contact.sendContactMessage({name:'Sam',email:`noaddr${n}@example.org`,topic:TOPICS[0],message:'Hello, a question about the course.'}),null)).ok).toBe(true)
  })
  it(`contact: the same email is limited to ${LIMITS.contactEmail.max} even when the address changes`,async()=>{
    const send=(n:number)=>as('visitor',()=>contact.sendContactMessage({name:'Sam',email:'sam@example.org',topic:TOPICS[0],message:'Hello, a question about the course.'}),`198.51.100.${n}`)
    for(let n=0;n<LIMITS.contactEmail.max;n++)expect((await send(n)).ok).toBe(true)
    expect(await send(50)).toEqual({ok:false,error:TOO_MANY})
  })
  it('the message is the site copy',()=>{expect(TOO_MANY).toBe('Too many attempts. Please try again later.')})
  it('a window ends',()=>{
    const t=0
    for(let n=0;n<LIMITS.contact.max;n++)expect(hit('contact',['a'],t).ok).toBe(true)
    expect(hit('contact',['a'],t)).toEqual({ok:false,retryAfterSeconds:LIMITS.contact.windowMs/1000})
    expect(hit('contact',['a'],t+LIMITS.contact.windowMs).ok).toBe(true)
  })
  it('keys are salted hashes: no address or id is kept as written',()=>{
    const k=limitKey('contact',['203.0.113.7'])
    expect(k).not.toContain('203.0.113.7')
    expect(k).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(limitKey('contact',['203.0.113.7'])).toBe(k)
    expect(limitKey('signUp',['203.0.113.7'])).not.toBe(k)
  })
  it(`memory is capped at ${MAX_KEYS} keys`,()=>{
    for(let n=0;n<MAX_KEYS+500;n++)hit('progress',[`caller-${n}`])
    expect(rateLimitKeys()).toBeLessThanOrEqual(MAX_KEYS)
  })
})

describe('clientAddress',()=>{
  it('takes the entry the proxy added (the last), not what the client sent',()=>{
    expect(clientAddress(new Headers({'x-forwarded-for':'1.1.1.1, 203.0.113.7'}))).toBe('203.0.113.7')
    expect(clientAddress(new Headers({'x-real-ip':'203.0.113.8'}))).toBe('203.0.113.8')
    expect(clientAddress(new Headers())).toBeUndefined()
  })
  it('TRUSTED_PROXY_HOPS: the client is that many entries from the end',()=>{
    const h=new Headers({'x-forwarded-for':'6.6.6.6, 203.0.113.7, 10.0.0.2'})
    expect(clientAddress(h,1)).toBe('10.0.0.2')
    expect(clientAddress(h,2)).toBe('203.0.113.7')
    expect(clientAddress(new Headers({'x-forwarded-for':'203.0.113.7'}),2)).toBeUndefined()
  })
  it('0 hops trusts no forwarding header',()=>{
    expect(clientAddress(new Headers({'x-forwarded-for':'203.0.113.7','x-real-ip':'203.0.113.8'}),0)).toBeUndefined()
  })
})
