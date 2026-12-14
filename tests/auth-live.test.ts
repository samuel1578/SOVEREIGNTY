import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest'
// PLAN.md Sprint 5.3 — sign-up, sign-in and the session with mocks off, against a fake Supabase client.
// F-20: known and unknown addresses get the same reply. F-15: the role is read from public.profiles on every call.
const sb=vi.hoisted(()=>({
  otp:vi.fn(),oauth:vi.fn(),signOut:vi.fn(),getUser:vi.fn(),verify:vi.fn(),exchange:vi.fn(),rpc:vi.fn(),
  row:{value:null as unknown},flags:{google:false},
}))
vi.mock('@/lib/runtime-target',()=>({mocksOn:()=>false,reviewOn:()=>false}))
vi.mock('@/lib/config',async orig=>{
  const real=await orig<typeof import('@/lib/config')>()
  return {...real,get GOOGLE_SIGN_IN(){return sb.flags.google}}
})
vi.mock('@/lib/supabase/service',()=>({serviceClient:()=>({rpc:sb.rpc})}))
vi.mock('@/lib/supabase/server',()=>({
  SESSION_COOKIE_OPTIONS:{},
  userClient:async()=>({
    auth:{signInWithOtp:sb.otp,signInWithOAuth:sb.oauth,signOut:sb.signOut,getUser:sb.getUser,verifyOtp:sb.verify,exchangeCodeForSession:sb.exchange},
    from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:sb.row.value,error:null})})})}),
    // Sprint 5.4: a staff role counts only with a known, recent session start (public.session_started_at, D40).
    rpc:async()=>({data:new Date().toISOString(),error:null}),
  }),
}))
import {NextRequest} from 'next/server'
import {runWith} from '@/lib/services/store'
import * as auth from '@/lib/services/auth'
import * as onboarding from '@/lib/services/onboarding'
import {GET as callback} from '@/app/auth/callback/route'
import {GET as confirm} from '@/app/auth/confirm/route'
import {SITE_URL} from '@/lib/config'
import {resetRateLimits} from '@/lib/rate-limit'

const ctx=()=>({cookies:{},mockError:false,writes:[],ip:'203.0.113.9'})
const call=<T,>(fn:()=>Promise<T>)=>runWith(ctx(),fn)
const answers={marketing:true,preferredName:'Sam',broughtYou:'Quiet mornings'}
const authError=(status:number,code:string)=>Object.assign(new Error(code),{status,code,name:'AuthApiError'})
const profile=(role:string)=>({id:'7b0c1c56-4b0e-4f6f-9d2a-000000000001',email:'sam@example.org',full_name:'Sam Example',preferred_name:'Sam',role,
  created_at:'2026-12-04T10:00:00Z',avatar_url:null,country:null,age_range:null,brought_you:null,practice:null,heard_from:null,notes:null,marketing:false})

beforeEach(()=>{
  vi.stubEnv('RATE_LIMIT_SALT','test-salt-0123456789abcdef');vi.stubEnv('DEPLOY_TARGET','production')
  for(const f of [sb.otp,sb.oauth,sb.signOut,sb.getUser,sb.verify,sb.exchange,sb.rpc])f.mockReset()
  sb.otp.mockResolvedValue({data:{},error:null});sb.rpc.mockResolvedValue({data:true,error:null})
  sb.signOut.mockResolvedValue({error:null});sb.row.value=null;sb.flags.google=false
  resetRateLimits()
  vi.spyOn(console,'error').mockImplementation(()=>{})
})
afterEach(()=>{vi.unstubAllEnvs();vi.restoreAllMocks()})

describe('sendMagicLink (mocks off)',()=>{
  it('asks Supabase for a sign-in link that lands on /auth/confirm, and never creates an account',async()=>{
    expect(await call(()=>auth.sendMagicLink(' Sam@Example.org ','/courses/tier-2'))).toEqual({ok:true,data:true})
    expect(sb.otp).toHaveBeenCalledWith({email:'sam@example.org',options:{shouldCreateUser:false,emailRedirectTo:`${SITE_URL}/auth/confirm?next=%2Fcourses%2Ftier-2`}})
  })
  it('an unsafe next becomes My library',async()=>{
    await call(()=>auth.sendMagicLink('sam@example.org','https://evil.example/x'))
    expect(sb.otp.mock.calls[0][0].options.emailRedirectTo).toBe(`${SITE_URL}/auth/confirm?next=%2Faccount%2Flibrary`)
  })
  it('F-20 — an address with no account gets exactly the same reply, and nothing is logged',async()=>{
    const known=await call(()=>auth.sendMagicLink('known@example.org'))
    sb.otp.mockResolvedValue({data:{},error:authError(422,'otp_disabled')})
    const unknown=await call(()=>auth.sendMagicLink('unknown@example.org'))
    expect(unknown).toEqual(known)
    expect(console.error).not.toHaveBeenCalled()
  })
  it('Supabase\'s own limit is logged but still answered the same way',async()=>{
    sb.otp.mockResolvedValue({data:{},error:authError(429,'over_email_send_rate_limit')})
    expect(await call(()=>auth.sendMagicLink('sam@example.org'))).toEqual({ok:true,data:true})
    expect(console.error).toHaveBeenCalled()
  })
  it('an outage is an error with a reference, not a false "sent"',async()=>{
    sb.otp.mockResolvedValue({data:{},error:authError(500,'unexpected_failure')})
    const r=await call(()=>auth.sendMagicLink('sam@example.org'))
    expect(r.ok).toBe(false)
    if(!r.ok)expect(r.error).toMatch(/Reference [0-9a-f]{8}/)
  })
  it('the app limit refuses politely before Supabase is asked',async()=>{
    sb.rpc.mockResolvedValue({data:false,error:null})
    expect(await call(()=>auth.sendMagicLink('sam@example.org'))).toEqual({ok:false,error:'Too many attempts. Please try again later.'})
    expect(sb.otp).not.toHaveBeenCalled()
  })
  it('a malformed address is refused without calling Supabase',async()=>{
    expect((await call(()=>auth.sendMagicLink('nope'))).ok).toBe(false)
    expect(sb.otp).not.toHaveBeenCalled()
  })
})

describe('startSignUp (mocks off)',()=>{
  const go=(email:string,extra={})=>call(()=>onboarding.startSignUp({name:'Sam Example',email,terms:true,answers,...extra}))
  it('creates the account on first use, with the answers as metadata and no photo',async()=>{
    expect(await go('Sam@Example.org',{avatarUrl:'data:image/jpeg;base64,AAAA',next:'/courses/tier-1'})).toEqual({ok:true,data:{email:'sam@example.org'}})
    const {email,options}=sb.otp.mock.calls[0][0]
    expect(email).toBe('sam@example.org')
    expect(options.shouldCreateUser).toBe(true)
    expect(options.emailRedirectTo).toBe(`${SITE_URL}/auth/confirm?next=%2Fcourses%2Ftier-1`)
    expect(options.data).toMatchObject({full_name:'Sam Example',preferred_name:'Sam',brought_you:'Quiet mornings',marketing:true})
    expect(options.data.terms_accepted_at).toMatch(/^\d{4}-\d{2}-\d{2}T/)
    expect(JSON.stringify(options.data)).not.toContain('data:image')
    expect(options.data).not.toHaveProperty('role')
  })
  it('F-20 — an existing account gets the same reply',async()=>{
    const fresh=await go('new@example.org')
    sb.otp.mockResolvedValue({data:{},error:null})
    const existing=await go('member@example.com')
    expect(Object.keys(existing.ok?existing.data:{})).toEqual(Object.keys(fresh.ok?fresh.data:{}))
    expect(existing.ok&&fresh.ok).toBe(true)
  })
  // Live test, 14 Dec 2026: a refused send still showed "Check your email". Every address gets an email on sign-up,
  // so saying it wasn't sent tells nothing about whether an account exists (F-20 holds). Sign-in keeps the same reply.
  it('Supabase\'s email limit is a plain error, not a false "Check your email"',async()=>{
    sb.otp.mockResolvedValue({data:{},error:authError(429,'over_email_send_rate_limit')})
    expect(await go('sam@example.org')).toEqual({ok:false,error:"We couldn't send your email just now. Please wait a few minutes and try again."})
  })
  it('any other refused send is an error with a reference',async()=>{
    sb.otp.mockResolvedValue({data:{},error:authError(400,'email_address_invalid')})
    const r=await go('sam@example.org')
    expect(r.ok).toBe(false)
    if(!r.ok)expect(r.error).toMatch(/Reference [0-9a-f]{8}/)
  })
})

describe('session and roles (mocks off)',()=>{
  it('getSession: nobody signed in is null',async()=>{
    sb.getUser.mockResolvedValue({data:{user:null},error:null})
    expect(await call(()=>auth.getSession())).toEqual({ok:true,data:null})
  })
  it('getSession: the profile, with the role from the database',async()=>{
    sb.getUser.mockResolvedValue({data:{user:{id:profile('member').id}},error:null});sb.row.value=profile('assistant')
    const r=await call(()=>auth.getSession())
    expect(r.ok&&r.data).toMatchObject({name:'Sam Example',email:'sam@example.org',role:'assistant',joinedAt:'2026-12-04'})
  })
  it('F-15 — a demoted assistant is refused on the next call',async()=>{
    sb.getUser.mockResolvedValue({data:{user:{id:profile('member').id}},error:null})
    sb.row.value=profile('assistant')
    expect(await call(()=>auth.requireRole(['assistant','owner']))).toEqual({ok:true,data:true})
    sb.row.value=profile('member')
    expect(await call(()=>auth.requireRole(['assistant','owner']))).toEqual({ok:true,data:false})
  })
  it('signOut ends the session in Supabase',async()=>{
    expect((await call(()=>auth.signOut())).ok).toBe(true)
    expect(sb.signOut).toHaveBeenCalledWith({scope:'local'})
  })
  it('review mocks stay closed',async()=>{
    expect((await call(()=>auth.switchIdentity('owner'))).ok).toBe(false)
    expect((await call(()=>onboarding.confirmSignUp('0'.repeat(32)))).ok).toBe(false)
  })
})

describe('Google (mocks off)',()=>{
  it('is refused until the owner turns it on',async()=>{
    expect(await call(()=>auth.signInWithGoogle())).toEqual({ok:false,error:"Google sign-in isn't available yet. Please use your email address."})
    expect(sb.oauth).not.toHaveBeenCalled()
  })
  it('when on, returns the provider URL and comes back through /auth/callback',async()=>{
    sb.flags.google=true
    sb.oauth.mockResolvedValue({data:{url:'https://accounts.google.com/o/oauth2/v2/auth?x=1'},error:null})
    expect(await call(()=>auth.signInWithGoogle('/courses'))).toEqual({ok:true,data:{url:'https://accounts.google.com/o/oauth2/v2/auth?x=1'}})
    expect(sb.oauth).toHaveBeenCalledWith({provider:'google',options:{redirectTo:`${SITE_URL}/auth/callback?next=%2Fcourses`,skipBrowserRedirect:true}})
  })
})

describe('auth routes (mocks off)',()=>{
  const req=(path:string)=>new NextRequest('https://site.test'+path,{headers:{host:'evil.com'}})
  const loc=(r:Response)=>r.headers.get('location')
  it('/auth/confirm verifies the token and follows next',async()=>{
    sb.verify.mockResolvedValue({data:{},error:null})
    const r=await confirm(req('/auth/confirm?token_hash=abc123&type=email&next=%2Fcourses%2Ftier-1'))
    expect(sb.verify).toHaveBeenCalledWith({type:'email',token_hash:'abc123'})
    expect(r.status).toBe(307);expect(loc(r)).toBe('/courses/tier-1')
  })
  it('/auth/confirm takes next from a same-origin redirect_to, and ignores another site\'s',async()=>{
    sb.verify.mockResolvedValue({data:{},error:null})
    const same=encodeURIComponent(`${SITE_URL}/auth/confirm?next=/courses/tier-3`)
    expect(loc(await confirm(req(`/auth/confirm?token_hash=a&type=email&redirect_to=${same}`)))).toBe('/courses/tier-3')
    const other=encodeURIComponent('https://evil.example/auth/confirm?next=/admin')
    expect(loc(await confirm(req(`/auth/confirm?token_hash=a&type=email&redirect_to=${other}`)))).toBe('/account/library')
  })
  it.each([['no token','/auth/confirm?type=email'],['unknown type','/auth/confirm?token_hash=a&type=sms'],['recovery (no passwords here)','/auth/confirm?token_hash=a&type=recovery']])
  ('/auth/confirm refuses %s',async(_,path)=>{
    expect(loc(await confirm(req(path)))).toBe('/sign-in?expired=1')
    expect(sb.verify).not.toHaveBeenCalled()
  })
  it('/auth/confirm: an expired or used link goes back to sign-in',async()=>{
    sb.verify.mockResolvedValue({data:{},error:authError(403,'otp_expired')})
    expect(loc(await confirm(req('/auth/confirm?token_hash=a&type=email')))).toBe('/sign-in?expired=1')
  })
  it('/auth/callback exchanges the code and follows next',async()=>{
    sb.exchange.mockResolvedValue({data:{},error:null})
    const r=await callback(req('/auth/callback?code=xyz&next=%2Faccount%2Flibrary'))
    expect(sb.exchange).toHaveBeenCalledWith('xyz');expect(loc(r)).toBe('/account/library')
  })
  it('/auth/callback without a code, or with a failing one, goes back to sign-in',async()=>{
    expect(loc(await callback(req('/auth/callback?error=access_denied')))).toBe('/sign-in?expired=1')
    sb.exchange.mockResolvedValue({data:{},error:authError(400,'bad_code_verifier')})
    expect(loc(await callback(req('/auth/callback?code=xyz')))).toBe('/sign-in?expired=1')
  })
})
