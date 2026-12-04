import {beforeEach,describe,it,expect} from 'vitest'
import {as} from './helpers'
import {runWith,store} from '@/lib/services/store'
import * as onboarding from '@/lib/services/onboarding'
import * as member from '@/lib/services/member'
import {parseIdentity} from '@/lib/identity'
import {resetRateLimits} from '@/lib/rate-limit'

const answers={preferredName:'Sam',country:'Ghana',ageRange:'25–34',broughtYou:'  I wanted a quieter way to start the day.\nAnd to stop scrolling.  ',practice:'New to it',heardFrom:'Instagram',notes:'Hello',marketing:true}

describe('mock sign-up (onboarding)', ()=>{
  // Sprint 5.1 — sign-up is rate-limited per caller; every test here is the same caller.
  beforeEach(()=>resetRateLimits())
  it('refuses the legacy preset reasons (F-16: unknown fields are refused, not ignored)', async()=>{
    const r=await as('visitor',()=>onboarding.startSignUp({name:'Sam',email:'legacy@example.org',terms:true,answers:{...answers,reasons:['A legacy preset']}}))
    expect(r.ok).toBe(false)
    expect(store.people.some(p=>p.email==='legacy@example.org')||[...store.pending.values()].some(p=>p.email==='legacy@example.org')).toBe(false)
  })
  it('validates the account step', async()=>{
    expect((await as('visitor',()=>onboarding.startSignUp({name:'',email:'a@b.co',terms:true,answers}))).ok).toBe(false)
    expect((await as('visitor',()=>onboarding.startSignUp({name:'Sam',email:'nope',terms:true,answers}))).ok).toBe(false)
    expect((await as('visitor',()=>onboarding.startSignUp({name:'Sam',email:'a@b.co',terms:false,answers}))).ok).toBe(false)
  })
  it('F-20 — an existing account gets the same reply as a new address',async()=>{
    const shape=(r:Awaited<ReturnType<typeof onboarding.startSignUp>>)=>r.ok?{ok:true,keys:Object.keys(r.data).sort(),token:typeof r.data.token}:r
    const known=await as('visitor',()=>onboarding.startSignUp({name:'Sam',email:'member@example.com',terms:true,answers}))
    const unknown=await as('visitor',()=>onboarding.startSignUp({name:'Sam',email:'brand-new@example.org',terms:true,answers}))
    expect(known.ok).toBe(true)
    expect(shape(known)).toEqual(shape(unknown))
  })
  it('rejects non-image avatars', async()=>{
    const r=await as('visitor',()=>onboarding.startSignUp({name:'Sam',email:'x@y.co',terms:true,answers,avatarUrl:'data:text/html;base64,PGI+'}))
    expect(r.ok).toBe(false)
  })
  it('creates a member with answers after confirmation and signs them in', async()=>{
    const r=await as('visitor',()=>onboarding.startSignUp({name:'Sam Example',email:'Sam@Example.org',terms:true,answers,avatarUrl:'data:image/jpeg;base64,AAAA'}))
    if(!r.ok)throw Error(r.error)
    expect(store.people.some(p=>p.email==='sam@example.org')).toBe(false)
    const ctx={cookies:{} as Record<string,string>,mockError:false,writes:[]}
    const c=await runWith(ctx,()=>onboarding.confirmSignUp(r.data.token!))
    if(!c.ok)throw Error(c.error)
    const p=store.people.find(p=>p.email==='sam@example.org')!
    expect(p.role).toBe('member')
    expect(p.avatarUrl).toBe('data:image/jpeg;base64,AAAA')
    // C4 — free text is kept (trimmed, line breaks intact); preset reasons are no longer accepted.
    expect(p.onboarding?.broughtYou).toBe('I wanted a quieter way to start the day.\nAnd to stop scrolling.')
    expect(p.onboarding?.reasons).toBeUndefined()
    expect(p.onboarding?.preferredName).toBe('Sam')
    expect(ctx.cookies['rts-review']).toBe(p.id)
    expect(parseIdentity(p.id)).toBe(p.id)
    // Token is single-use.
    expect((await as('visitor',()=>onboarding.confirmSignUp(r.data.token!))).ok).toBe(false)
    // New member starts with an empty library and can change their photo.
    expect(await as(p.id as `u-${string}`,()=>member.getLibrary())).toEqual({ok:true,data:[]})
    expect((await as(p.id as `u-${string}`,()=>onboarding.updateAvatar(null))).ok).toBe(true)
    expect(p.avatarUrl).toBeUndefined()
  })
  it('clips "what brought you" to 1000 characters on the server and allows it empty', async()=>{
    const long=await as('visitor',()=>onboarding.startSignUp({name:'Lee',email:'lee@example.org',terms:true,answers:{...answers,broughtYou:'x'.repeat(1500)}}))
    if(!long.ok)throw Error(long.error)
    expect(store.pending.get(long.data.token!)?.onboarding?.broughtYou).toHaveLength(1000)
    const empty=await as('visitor',()=>onboarding.startSignUp({name:'Kim',email:'kim@example.org',terms:true,answers:{marketing:false}}))
    if(!empty.ok)throw Error(empty.error)
    expect(store.pending.get(empty.data.token!)?.onboarding?.broughtYou).toBeUndefined()
  })
  it('refuses prototype-shaped tokens without corrupting the store, then still signs a normal user up', async()=>{
    const before=store.people.length
    for(const token of ['constructor','__proto__','prototype','toString','hasOwnProperty']){
      const r=await as('visitor',()=>onboarding.confirmSignUp(token))
      expect(r.ok).toBe(false)
      if(!r.ok)expect(r.error).toBe('That link has expired or was already used. Please sign up again.')
    }
    expect(store.people.length).toBe(before)
    // The same process still signs a normal visitor up and confirms them.
    const s=await as('visitor',()=>onboarding.startSignUp({name:'After Tokens',email:'after-tokens@example.org',terms:true,answers:{marketing:false}}))
    if(!s.ok)throw Error(s.error)
    const c=await as('visitor',()=>onboarding.confirmSignUp(s.data.token!))
    expect(c.ok).toBe(true)
    expect(store.people.some(p=>p.email==='after-tokens@example.org')).toBe(true)
  })
  it('keeps every client-keyed store free of a prototype', ()=>{
    for(const keyed of [store.access,store.progress,store.completed,store.pages,store.media.uploads,store.media.slots,store.media.history,store.purchaseHistory])
      expect(Object.getPrototypeOf(keyed)).toBeNull()
  })
  it('refuses avatar changes when signed out', async()=>{
    expect((await as('visitor',()=>onboarding.updateAvatar(null))).ok).toBe(false)
  })
  it('ignores malformed identity cookies', ()=>{
    expect(parseIdentity('u-../../x')).toBe('visitor')
    expect(parseIdentity('admin')).toBe('visitor')
  })
})
