import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest'
// PLAN.md Sprint 5.4 (D33, D40, F-15, F-22) — with mocks off, the caller is resolved once per request from the auth
// server (getUser) and public.profiles, and guard() reads that: no review cookie, no client hint, no second factor.
// Staff sessions older than STAFF_SESSION_HOURS are refused with their own message; members are never time-boxed.
const sb=vi.hoisted(()=>({
  cookies:[] as {name:string;value:string}[],
  user:null as {id:string}|null,userError:false,role:'member' as string,started:null as string|null,rpcError:false,
  getUser:0,rpc:0,
}))
vi.mock('@/lib/runtime-target',()=>({mocksOn:()=>false,reviewOn:()=>false}))
vi.mock('next/headers',()=>({cookies:async()=>({getAll:()=>sb.cookies,set:()=>{}}),headers:async()=>new Headers()}))
vi.mock('@/lib/supabase/server',()=>({
  SESSION_COOKIE_OPTIONS:{},
  userClient:async()=>({
    auth:{getUser:async()=>{sb.getUser++;return sb.userError?{data:{user:null},error:new Error('down')}:{data:{user:sb.user},error:null}}},
    from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:sb.user?profile(sb.role):null,error:null})})})}),
    rpc:async()=>{sb.rpc++;return sb.rpcError?{data:null,error:new Error('missing function')}:{data:sb.started,error:null}},
  }),
}))
import {withRequest} from '@/lib/services/request'
import {guard,role,staff,isOwner} from '@/lib/services/store'
import * as auth from '@/lib/services/auth'
import {SESSION_ENDED,TEAM_ONLY,STAFF_SESSION_HOURS,staffSessionFresh,adminGate,adminGateTarget} from '@/lib/staff-session'

const ID='7b0c1c56-4b0e-4f6f-9d2a-000000000001'
const SESSION={name:'sb-madeupref-auth-token',value:'base64-xyz'}
function profile(r:string){return {id:ID,email:'sam@example.org',full_name:'Sam',preferred_name:null,role:r,created_at:'2026-12-01T10:00:00Z',
  avatar_url:null,country:null,age_range:null,brought_you:null,practice:null,heard_from:null,notes:null,marketing:false}}
const hoursAgo=(h:number)=>new Date(Date.now()-h*3600_000).toISOString()
const signIn=(r:string,startedHoursAgo:number|null=1)=>{sb.cookies=[SESSION];sb.user={id:ID};sb.role=r;sb.started=startedHoursAgo===null?null:hoursAgo(startedHoursAgo)}
/** What guard() says, inside one request. */
const guardSays=(owner=false)=>withRequest(async()=>{try{guard(owner);return 'ok'}catch(e){return (e as Error).message}})

beforeEach(()=>{
  vi.spyOn(globalThis,'setTimeout').mockImplementation(((fn:()=>void)=>{queueMicrotask(fn);return 0}) as unknown as typeof setTimeout)
  vi.spyOn(console,'error').mockImplementation(()=>{})
  Object.assign(sb,{cookies:[],user:null,userError:false,role:'member',started:null,rpcError:false,getUser:0,rpc:0})
})
afterEach(()=>vi.restoreAllMocks())

describe('staff session rules (lib/staff-session.ts)',()=>{
  it(`a session is fresh for ${STAFF_SESSION_HOURS} hours from sign-in, and an unknown start is not`,()=>{
    const now=Date.parse('2026-12-05T20:00:00Z')
    expect(staffSessionFresh('2026-12-05T08:00:01Z',now)).toBe(true)
    expect(staffSessionFresh('2026-12-05T08:00:00Z',now)).toBe(false)
    expect(staffSessionFresh(null,now)).toBe(false)
    expect(staffSessionFresh('not a date',now)).toBe(false)
    expect(staffSessionFresh('2026-12-05T21:00:00Z',now)).toBe(false)
  })
  it('the /admin gate: signed out → sign-in, member → not available, stale staff → sign in again',()=>{
    expect(adminGate({signedIn:false,role:null})).toBe('sign-in')
    expect(adminGate({signedIn:true,role:'member',startedAt:Date.now()})).toBe('not-staff')
    expect(adminGate({signedIn:true,role:'assistant',startedAt:Date.now()})).toBe('ok')
    expect(adminGate({signedIn:true,role:'owner',startedAt:hoursAgo(13)})).toBe('session-ended')
    expect(adminGateTarget('session-ended','/admin/tiers')).toBe('/sign-in?next=%2Fadmin%2Ftiers&ended=1')
    expect(adminGateTarget('not-staff','/admin')).toBe('/staff-only')
  })
})

describe('the guard with mocks off',()=>{
  it('no Supabase session cookie: visitor, and the auth server is not asked',async()=>{
    expect(await guardSays()).toBe(TEAM_ONLY)
    expect(sb.getUser).toBe(0)
  })
  it('review cookies and the UI hints grant nothing',async()=>{
    sb.cookies=[{name:'rts-review',value:'owner'},{name:'rts-staff',value:'owner'},{name:'rts-auth',value:'1'}]
    expect(await guardSays()).toBe(TEAM_ONLY)
  })
  it('a member is refused; their session age is never looked up',async()=>{
    signIn('member')
    expect(await guardSays()).toBe(TEAM_ONLY)
    expect(sb.rpc).toBe(0)
  })
  it('the assistant passes staff guards and is refused owner-only ones',async()=>{
    signIn('assistant')
    expect(await guardSays()).toBe('ok')
    expect(await guardSays(true)).toBe(TEAM_ONLY)
  })
  it('the owner passes owner-only guards',async()=>{
    signIn('owner')
    expect(await guardSays(true)).toBe('ok')
    expect(await withRequest(async()=>({role:role(),staff:staff(),owner:isOwner()}))).toEqual({role:'owner',staff:true,owner:true})
  })
  it('D40 — a staff session past its time box is refused with the "session ended" message',async()=>{
    signIn('owner',STAFF_SESSION_HOURS+0.5)
    expect(await guardSays()).toBe(SESSION_ENDED)
    expect(await guardSays(true)).toBe(SESSION_ENDED)
  })
  it('D40 — an unknown session start fails closed',async()=>{
    signIn('assistant',null)
    expect(await guardSays()).toBe(SESSION_ENDED)
  })
  it('if the auth server or the database fails, the caller is treated as signed out',async()=>{
    signIn('owner');sb.rpcError=true
    expect(await guardSays()).toBe(TEAM_ONLY)
    sb.rpcError=false;sb.userError=true
    expect(await guardSays()).toBe(TEAM_ONLY)
  })
  it('F-15 — a demoted or removed staff member is refused on their very next request',async()=>{
    signIn('assistant')
    expect(await guardSays()).toBe('ok')
    sb.role='member'
    expect(await guardSays()).toBe(TEAM_ONLY)
    sb.role='assistant';sb.user=null
    expect(await guardSays()).toBe(TEAM_ONLY)
  })
})

describe('auth services with mocks off use the same caller',()=>{
  it('requireRole counts a staff role only inside the time box; members are not time-boxed',async()=>{
    signIn('owner')
    expect(await withRequest(()=>auth.requireRole(['owner','assistant']))).toEqual({ok:true,data:true})
    signIn('owner',13)
    expect(await withRequest(()=>auth.requireRole(['owner','assistant']))).toEqual({ok:true,data:false})
    signIn('member',null)
    expect(await withRequest(()=>auth.requireRole(['member']))).toEqual({ok:true,data:true})
  })
  it('getSession reuses the caller resolved for the request (one auth-server call)',async()=>{
    signIn('member')
    const r=await withRequest(()=>auth.getSession())
    expect(r.ok&&r.data?.role).toBe('member')
    expect(sb.getUser).toBe(1)
  })
})
