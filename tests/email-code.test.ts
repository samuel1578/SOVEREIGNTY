import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest'
// Sign-in by email code, with mocks off, against a fake Supabase client. The code is for a person whose magic link
// opened in the mail app's own browser: verifyOtp({email, token, type:'email'}) signs in on this device and the page
// goes where the link would. Wrong, expired and unknown-address codes get one sentence (F-20). Attempts are limited
// per address and per email, on top of Supabase's limits. The link itself is unchanged.
const sb=vi.hoisted(()=>({otp:vi.fn(),verify:vi.fn(),rpc:vi.fn()}))
vi.mock('@/lib/runtime-target',()=>({mocksOn:()=>false,reviewOn:()=>false}))
vi.mock('next/headers',()=>({headers:async()=>new Headers({'user-agent':'Test','x-real-ip':'203.0.113.9'}),cookies:async()=>({getAll:()=>[],set:()=>{}})}))
vi.mock('@/lib/supabase/service',()=>({serviceClient:()=>({rpc:sb.rpc})}))
vi.mock('@/lib/supabase/server',()=>({
  SESSION_COOKIE_OPTIONS:{},
  userClient:async()=>({auth:{signInWithOtp:sb.otp,verifyOtp:sb.verify},rpc:sb.rpc,
    from:()=>({select:()=>({eq:()=>({overrideTypes:async()=>({data:[],error:null})})})})}),
}))
import {NextRequest} from 'next/server'
import {runWith} from '@/lib/services/store'
import * as auth from '@/lib/services/auth'
import {CODE_REFUSED} from '@/lib/services/live-auth'
import {GET as confirm} from '@/app/auth/confirm/route'
import {OTP_LENGTH,SITE_URL} from '@/lib/config'
import {copy} from '@/lib/copy'
import {resetRateLimits} from '@/lib/rate-limit'

const call=<T,>(fn:()=>Promise<T>,ip='203.0.113.9')=>runWith({cookies:{},mockError:false,writes:[],ip},fn)
const authError=(status:number,code:string)=>Object.assign(new Error(code),{status,code,name:'AuthApiError'})
const CODE='1'.repeat(OTP_LENGTH-1)+'7'
const user={id:'7b0c1c56-4b0e-4f6f-9d2a-000000000001',email:'sam@example.org'}

beforeEach(()=>{
  vi.stubEnv('RATE_LIMIT_SALT','test-salt-0123456789abcdef');vi.stubEnv('DEPLOY_TARGET','production')
  for(const f of [sb.otp,sb.verify,sb.rpc])f.mockReset()
  sb.otp.mockResolvedValue({data:{},error:null});sb.verify.mockResolvedValue({data:{user,session:{}},error:null})
  sb.rpc.mockResolvedValue({data:'not-staff',error:null})
  resetRateLimits()
  vi.spyOn(console,'error').mockImplementation(()=>{})
})
afterEach(()=>{vi.unstubAllEnvs();vi.restoreAllMocks()})

describe('verifyEmailCode (mocks off)',()=>{
  it('a correct code signs in through verifyOtp with type email, and returns where the link would land',async()=>{
    const r=await call(()=>auth.verifyEmailCode(' Sam@Example.org ',CODE,'/courses/tier-1'))
    expect(r).toEqual({ok:true,data:{next:'/courses/tier-1'}})
    expect(sb.verify).toHaveBeenCalledWith({email:'sam@example.org',token:CODE,type:'email'})
  })
  it('a pasted code with spaces or dashes is accepted',async()=>{
    const spaced=CODE.slice(0,3)+' '+CODE.slice(3,-1)+'-'+CODE.slice(-1)
    expect((await call(()=>auth.verifyEmailCode('sam@example.org',spaced))).ok).toBe(true)
    expect(sb.verify.mock.calls[0][0].token).toBe(CODE)
  })
  it('the redirect target is the link’s: a safe next is kept, another site or nothing goes to My library',async()=>{
    expect(await call(()=>auth.verifyEmailCode('sam@example.org',CODE,'/account'))).toEqual({ok:true,data:{next:'/account'}})
    expect(await call(()=>auth.verifyEmailCode('sam@example.org',CODE,'https://evil.example/x'))).toEqual({ok:true,data:{next:'/account/library'}})
    expect(await call(()=>auth.verifyEmailCode('sam@example.org',CODE,'//evil.example'))).toEqual({ok:true,data:{next:'/account/library'}})
    expect(await call(()=>auth.verifyEmailCode('sam@example.org',CODE))).toEqual({ok:true,data:{next:'/account/library'}})
  })
  it('a wrong code is refused in plain words',async()=>{
    sb.verify.mockResolvedValue({data:{user:null,session:null},error:authError(403,'otp_expired')})
    expect(await call(()=>auth.verifyEmailCode('sam@example.org',CODE))).toEqual({ok:false,error:CODE_REFUSED})
  })
  it('an expired or used code gets the same words, as does an address with no account (F-20)',async()=>{
    sb.verify.mockResolvedValue({data:{user:null,session:null},error:authError(403,'otp_expired')})
    const expired=await call(()=>auth.verifyEmailCode('sam@example.org',CODE))
    sb.verify.mockResolvedValue({data:{user:null,session:null},error:authError(400,'user_not_found')})
    const nobody=await call(()=>auth.verifyEmailCode('nobody@example.org',CODE))
    expect(expired).toEqual({ok:false,error:CODE_REFUSED})
    expect(nobody).toEqual(expired)
  })
  it('a code of the wrong length or with letters never reaches Supabase',async()=>{
    for(const c of ['12','1'.repeat(OTP_LENGTH+1),'12ab'+'1'.repeat(OTP_LENGTH-4)])
      expect(await call(()=>auth.verifyEmailCode('sam@example.org',c))).toEqual({ok:false,error:`Enter the ${OTP_LENGTH}-digit code from the email.`})
    expect(sb.verify).not.toHaveBeenCalled()
  })
  it('the limiter refuses the 6th attempt for one email, from any address, before Supabase is asked',async()=>{
    sb.verify.mockResolvedValue({data:{user:null,session:null},error:authError(403,'otp_expired')})
    for(let i=0;i<5;i++)await call(()=>auth.verifyEmailCode('sam@example.org',CODE),`198.51.100.${i}`)
    expect(await call(()=>auth.verifyEmailCode('SAM@example.org',CODE),'198.51.100.99')).toEqual({ok:false,error:copy('error.tooMany')})
    expect(sb.verify).toHaveBeenCalledTimes(5)
  })
  it('the limiter also counts per address, across emails',async()=>{
    sb.verify.mockResolvedValue({data:{user:null,session:null},error:authError(403,'otp_expired')})
    for(let i=0;i<20;i++)await call(()=>auth.verifyEmailCode(`p${i}@example.org`,CODE))
    expect(await call(()=>auth.verifyEmailCode('new@example.org',CODE))).toEqual({ok:false,error:copy('error.tooMany')})
  })
  it('Supabase’s own rate limit is "too many attempts" too; an outage is a plain error with no detail',async()=>{
    sb.verify.mockResolvedValue({data:{user:null,session:null},error:authError(429,'over_request_rate_limit')})
    expect(await call(()=>auth.verifyEmailCode('sam@example.org',CODE))).toEqual({ok:false,error:copy('error.tooMany')})
    sb.verify.mockResolvedValue({data:{user:null,session:null},error:authError(500,'unexpected_failure')})
    const r=await call(()=>auth.verifyEmailCode('sam@example.org',CODE))
    expect(r.ok).toBe(false)
    expect(JSON.stringify(r)).not.toContain('unexpected_failure')
  })
  it('a staff sign-in by code notes the device, as the link does',async()=>{
    await call(()=>auth.verifyEmailCode('sam@example.org',CODE))
    expect(sb.rpc).toHaveBeenCalledWith('note_staff_device',{fingerprint:expect.any(String)})
  })
})

describe('the magic link is unchanged',()=>{
  it('sendMagicLink still asks for a link to /auth/confirm, never creating an account',async()=>{
    expect(await call(()=>auth.sendMagicLink('sam@example.org','/courses/tier-1'))).toEqual({ok:true,data:true})
    expect(sb.otp).toHaveBeenCalledWith({email:'sam@example.org',options:{shouldCreateUser:false,emailRedirectTo:`${SITE_URL}/auth/confirm?next=${encodeURIComponent('/courses/tier-1')}`}})
  })
  it('/auth/confirm still verifies the token hash and follows next',async()=>{
    const res=await confirm(new NextRequest(`${SITE_URL}/auth/confirm?token_hash=abc&type=email&next=%2Fcourses%2Ftier-1`))
    expect(sb.verify).toHaveBeenCalledWith({type:'email',token_hash:'abc'})
    expect(res.headers.get('Location')).toBe('/courses/tier-1')
  })
  it('the code and the link share the sign-in limits only where they should: links keep their own counter',async()=>{
    sb.verify.mockResolvedValue({data:{user:null,session:null},error:authError(403,'otp_expired')})
    for(let i=0;i<5;i++)await call(()=>auth.verifyEmailCode('sam@example.org',CODE))
    expect((await call(()=>auth.sendMagicLink('sam@example.org'))).ok).toBe(true)
  })
})
