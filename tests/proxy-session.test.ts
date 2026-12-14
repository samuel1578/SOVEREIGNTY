import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest'
// PLAN.md Sprints 5.3 and 5.4 — proxy.ts with mocks off: the session is refreshed from verified claims, /account needs a
// signed-in user, /admin is for staff only (role from public.profiles, session inside its time box: D33, D40), and the
// `rts-auth` / `rts-staff` UI hints follow the verified state.
const claims=vi.hoisted(()=>({sub:null as string|null,calls:0,role:null as string|null,started:null as string|null,reads:0,profileError:false}))
vi.mock('@/lib/runtime-target',()=>({mocksOn:()=>false,reviewOn:()=>false}))
vi.mock('@supabase/ssr',()=>({createServerClient:()=>({
  auth:{getClaims:async()=>{claims.calls++;return {data:claims.sub?{claims:{sub:claims.sub}}:null,error:null}}},
  from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>{claims.reads++;if(claims.profileError)throw new Error('down');return {data:claims.role?{role:claims.role}:null,error:null}}})})}),
  rpc:async()=>({data:claims.started,error:null}),
})}))
import {NextRequest} from 'next/server'
import {proxy} from '@/proxy'

const req=(path:string,cookie='')=>new NextRequest('https://site.test'+path,{headers:cookie?{cookie}:{}})
const hint=(r:Response)=>r.headers.get('set-cookie')?.match(/rts-auth=([^;]*)/)?.[1]
beforeEach(()=>{
  vi.stubEnv('DEPLOY_TARGET','production')
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL','https://made-up.supabase.co');vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY','made-up-publishable')
  claims.sub=null;claims.calls=0;claims.role=null;claims.started=null;claims.reads=0;claims.profileError=false
})
const ID='7b0c1c56-4b0e-4f6f-9d2a-000000000001'
const hoursAgo=(h:number)=>new Date(Date.now()-h*3600_000).toISOString()
const staffHint=(r:Response)=>r.headers.get('set-cookie')?.match(/rts-staff=([^;]*)/)?.[1]
afterEach(()=>vi.unstubAllEnvs())

describe('proxy with mocks off',()=>{
  it('/account without a session goes to sign-in, keeping where they were going',async()=>{
    const r=await proxy(req('/account/library'))
    expect(r.headers.get('location')).toBe('https://site.test/sign-in?next=%2Faccount%2Flibrary')
  })
  it('/account with a verified session goes through and sets the UI hint',async()=>{
    claims.sub='7b0c1c56-4b0e-4f6f-9d2a-000000000001'
    const r=await proxy(req('/account/library'))
    expect(r.headers.get('x-middleware-next')).toBe('1')
    expect(hint(r)).toBe('1')
  })
  it('a forged hint cookie grants nothing and is cleared',async()=>{
    const r=await proxy(req('/account','rts-auth=1'))
    expect(r.headers.get('location')).toContain('/sign-in')
    expect(hint(r)).toBe('')
  })
  it('review cookies do nothing',async()=>{
    expect((await proxy(req('/account','rts-review=member'))).headers.get('location')).toContain('/sign-in')
  })
  it('/admin signed out goes to sign-in, keeping the page',async()=>{
    expect((await proxy(req('/admin/courses'))).headers.get('location')).toBe('https://site.test/sign-in?next=%2Fadmin%2Fcourses')
  })
  it('/admin as a member goes to the "not available" page and clears a stale staff hint',async()=>{
    claims.sub=ID;claims.role='member'
    const r=await proxy(req('/admin','rts-staff=owner'))
    expect(r.headers.get('location')).toBe('https://site.test/staff-only')
    expect(staffHint(r)).toBe('')
  })
  it('/admin as staff with a fresh session goes through, uncached, and sets the staff hint',async()=>{
    for(const role of ['owner','assistant']){
      claims.sub=ID;claims.role=role;claims.started=hoursAgo(1)
      const r=await proxy(req('/admin/messages'))
      expect(r.headers.get('x-middleware-next')).toBe('1')
      expect(r.headers.get('cache-control')).toBe('private, no-store')
      expect(staffHint(r)).toBe(role)
    }
  })
  it('D40 — a staff session past 12 hours goes back to sign-in',async()=>{
    claims.sub=ID;claims.role='owner';claims.started=hoursAgo(12.5)
    expect((await proxy(req('/admin/tiers'))).headers.get('location')).toBe('https://site.test/sign-in?next=%2Fadmin%2Ftiers&ended=1')
  })
  it('D40 — an unknown session start (migration 0007 missing, no session id) fails closed',async()=>{
    claims.sub=ID;claims.role='owner';claims.started=null
    expect((await proxy(req('/admin'))).headers.get('location')).toContain('/sign-in?next=%2Fadmin&ended=1')
  })
  it('F-15 — a demoted staff member is refused on the next request; a failed role read refuses too',async()=>{
    claims.sub=ID;claims.role='assistant';claims.started=hoursAgo(1)
    expect((await proxy(req('/admin'))).headers.get('x-middleware-next')).toBe('1')
    claims.role='member'
    expect((await proxy(req('/admin'))).headers.get('location')).toBe('https://site.test/staff-only')
    claims.profileError=true
    expect((await proxy(req('/admin'))).headers.get('location')).toBe('https://site.test/staff-only')
  })
  it('a forged staff hint or review cookie opens nothing',async()=>{
    expect((await proxy(req('/admin','rts-staff=owner; rts-auth=1; rts-review=owner'))).headers.get('location')).toContain('/sign-in')
  })
  it('the role is read only for /admin and /account pages',async()=>{
    claims.sub=ID;claims.role='owner'
    await proxy(req('/'));await proxy(req('/courses'))
    expect(claims.reads).toBe(0)
  })
  it('D52 — staff who open a member page are sent to admin; members stay',async()=>{
    claims.sub=ID;claims.started=hoursAgo(1)
    for(const role of ['owner','assistant'] as const){
      claims.role=role
      for(const path of ['/account','/account/library'])expect((await proxy(req(path))).headers.get('location')).toBe('https://site.test/admin')
    }
    claims.role='member'
    expect((await proxy(req('/account/library'))).headers.get('x-middleware-next')).toBe('1')
  })
  it('static files do no session work',async()=>{
    await proxy(req('/_next/static/chunk.js'));await proxy(req('/brand/rts-logo-dark.png'))
    expect(claims.calls).toBe(0)
  })
  it('without the Supabase settings nobody is signed in (fails closed)',async()=>{
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL','')
    claims.sub='7b0c1c56-4b0e-4f6f-9d2a-000000000001'
    expect((await proxy(req('/account'))).headers.get('location')).toContain('/sign-in')
  })
})
