import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest'
// PLAN.md Sprint 5.4, D40 — new-device sign-in alerts for staff. The device is a salted hash of a coarse browser and
// network (nothing readable is kept); a first-seen device queues an alert email; nothing here can block sign-in.
const fake=vi.hoisted(()=>({mocks:true,rpc:vi.fn(),verify:vi.fn()}))
vi.mock('@/lib/runtime-target',()=>({mocksOn:()=>fake.mocks,reviewOn:()=>fake.mocks}))
vi.mock('@/lib/supabase/server',()=>({SESSION_COOKIE_OPTIONS:{},userClient:async()=>({auth:{verifyOtp:fake.verify},rpc:fake.rpc})}))
import type {SupabaseClient} from '@supabase/supabase-js'
import {NextRequest} from 'next/server'
import {coarseAgent,networkOf,deviceFingerprint} from '@/lib/staff-device'
import {noteStaffSignIn} from '@/lib/services/staff-signin'
import {sendAlert,newDeviceAlert} from '@/lib/services/alerts'
import {GET as confirm} from '@/app/auth/confirm/route'

const CHROME_WIN='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
const CHROME_WIN_NEWER=CHROME_WIN.replace('131.0.0.0','133.0.6943.54')
const EDGE_WIN=CHROME_WIN+' Edg/131.0.2903.70'
const SAFARI_IPHONE='Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'
/** `owners`: what public.profiles answers for role = 'owner' (D41: an assistant's alert copies them). */
const client=(owners:{id:string;email:string|null}[]=[])=>({rpc:fake.rpc,from:()=>({select:()=>({eq:()=>({overrideTypes:async()=>({data:owners,error:null})})})})}) as unknown as SupabaseClient
const headers=(ua=CHROME_WIN,ip='203.0.113.9')=>new Headers({'user-agent':ua,'x-forwarded-for':ip})
const USER={id:'7b0c1c56-4b0e-4f6f-9d2a-000000000001',email:'sam@example.org'}
const logged=(spy:{mock:{calls:unknown[][]}})=>JSON.stringify(spy.mock.calls)

let info:ReturnType<typeof vi.spyOn>,error:ReturnType<typeof vi.spyOn>
beforeEach(()=>{
  fake.mocks=true;fake.rpc.mockReset();fake.verify.mockReset()
  vi.stubEnv('RATE_LIMIT_SALT','test-salt-0123456789abcdef');vi.stubEnv('ALERT_EMAIL_API_KEY','')
  info=vi.spyOn(console,'info').mockImplementation(()=>{});error=vi.spyOn(console,'error').mockImplementation(()=>{})
})
afterEach(()=>{vi.unstubAllEnvs();vi.restoreAllMocks();vi.unstubAllGlobals()})

describe('the device fingerprint',()=>{
  it('keeps only the browser family and operating system',()=>{
    expect(coarseAgent(CHROME_WIN)).toBe('Chrome|Windows')
    expect(coarseAgent(EDGE_WIN)).toBe('Edge|Windows')
    expect(coarseAgent(SAFARI_IPHONE)).toBe('Safari|iOS')
    expect(coarseAgent(undefined)).toBe('other|other')
  })
  it('keeps only the network: IPv4 /24, IPv6 /48',()=>{
    expect(networkOf('203.0.113.9')).toBe('203.0.113.0/24')
    expect(networkOf('::ffff:203.0.113.9')).toBe('203.0.113.0/24')
    expect(networkOf('2001:db8:abcd:12::1')).toBe('2001:db8:abcd::/48')
    expect(networkOf('2001:0db8::7')).toBe('2001:db8:0::/48')
    for(const bad of ['999.1.1.1','garbage','',undefined])expect(networkOf(bad)).toBe('unknown')
  })
  it('is a 64-character hash that holds nothing readable, stable across browser updates and addresses in one network',()=>{
    const a=deviceFingerprint(CHROME_WIN,'203.0.113.9')!
    expect(a).toMatch(/^[0-9a-f]{64}$/)
    expect(deviceFingerprint(CHROME_WIN_NEWER,'203.0.113.200')).toBe(a)
    expect(deviceFingerprint(EDGE_WIN,'203.0.113.9')).not.toBe(a)
    expect(deviceFingerprint(CHROME_WIN,'198.51.100.9')).not.toBe(a)
    vi.stubEnv('RATE_LIMIT_SALT','another-salt-0123456789abcdef')
    expect(deviceFingerprint(CHROME_WIN,'203.0.113.9')).not.toBe(a)
  })
  it('mocks off without a salt: no fingerprint (nothing is recorded, sign-in goes on)',()=>{
    fake.mocks=false;vi.stubEnv('RATE_LIMIT_SALT','')
    expect(deviceFingerprint(CHROME_WIN,'203.0.113.9')).toBeNull()
  })
})

describe('noteStaffSignIn',()=>{
  it('a first-seen staff device queues the alert; the log carries no address',async()=>{
    fake.rpc.mockResolvedValue({data:'new',error:null})
    expect(await noteStaffSignIn(client(),USER,headers())).toBe('new')
    expect(fake.rpc).toHaveBeenCalledWith('note_staff_device',{fingerprint:expect.stringMatching(/^[0-9a-f]{64}$/)})
    await vi.waitFor(()=>expect(logged(info)).toContain('staff-new-device: pending transport'))
    expect(logged(info)).not.toContain('sam@example.org')
    expect(logged(info)).not.toContain('203.0.113')
  })
  it('D41 — an assistant’s alert copies every owner; an owner’s own alert goes only to her',async()=>{
    vi.stubEnv('ALERT_EMAIL_API_KEY','xkeysib-0123456789abcdef0123456789abcdef');vi.stubEnv('ALERT_EMAIL_FROM','alerts@example.org')
    const fetch=vi.fn().mockResolvedValue(new Response('{}',{status:201}));vi.stubGlobal('fetch',fetch)
    fake.rpc.mockResolvedValue({data:'new',error:null})
    const OWNER={id:'7b0c1c56-4b0e-4f6f-9d2a-0000000000aa',email:'owner@example.org'}
    expect(await noteStaffSignIn(client([OWNER]),USER,headers())).toBe('new')
    await vi.waitFor(()=>expect(fetch).toHaveBeenCalledTimes(1))
    expect(JSON.parse(fetch.mock.calls[0][1].body).cc).toEqual([{email:'owner@example.org'}])
    expect(await noteStaffSignIn(client([OWNER]),{id:OWNER.id,email:OWNER.email},headers())).toBe('new')
    await vi.waitFor(()=>expect(fetch).toHaveBeenCalledTimes(2))
    const own=JSON.parse(fetch.mock.calls[1][1].body)
    expect(own.to).toEqual([{email:'owner@example.org'}]);expect(own.cc).toBeUndefined()
  })
  it('a known device or a member sends nothing',async()=>{
    for(const data of ['known','not-staff']){
      fake.rpc.mockResolvedValue({data,error:null})
      expect(await noteStaffSignIn(client(),USER,headers())).toBe(data)
    }
    await new Promise(r=>setTimeout(r,0))
    expect(info).not.toHaveBeenCalled()
  })
  it('never throws: a database error or a missing user is reported, not raised',async()=>{
    fake.rpc.mockResolvedValue({data:null,error:new Error('function public.note_staff_device does not exist')})
    expect(await noteStaffSignIn(client(),USER,headers())).toBe('failed')
    fake.rpc.mockRejectedValue(new Error('network'))
    expect(await noteStaffSignIn(client(),USER,headers())).toBe('failed')
    expect(await noteStaffSignIn(client(),null,headers())).toBe('skipped')
    expect(logged(error)).not.toContain('sam@example.org')
  })
})

describe('sendAlert',()=>{
  it('without ALERT_EMAIL_API_KEY: logs "pending transport" with the kind only',async()=>{
    expect(await sendAlert(newDeviceAlert('sam@example.org'))).toBe('pending-transport')
    expect(logged(info)).toContain('staff-new-device')
    expect(logged(info)).not.toContain('sam@example.org')
  })
  it('D41 — a key without the verified sender address is still pending transport (no made-up sender)',async()=>{
    vi.stubEnv('ALERT_EMAIL_API_KEY','xkeysib-0123456789abcdef0123456789abcdef');vi.stubEnv('ALERT_EMAIL_FROM','')
    const fetch=vi.fn();vi.stubGlobal('fetch',fetch)
    expect(await sendAlert(newDeviceAlert('sam@example.org'))).toBe('pending-transport')
    expect(fetch).not.toHaveBeenCalled()
  })
  it('with a key: posts to Brevo with the key in the header; a refusal or outage is logged, never thrown',async()=>{
    vi.stubEnv('ALERT_EMAIL_API_KEY','xkeysib-0123456789abcdef0123456789abcdef');vi.stubEnv('ALERT_EMAIL_FROM','alerts@example.org')
    const fetch=vi.fn().mockResolvedValue(new Response('{}',{status:201}))
    vi.stubGlobal('fetch',fetch)
    expect(await sendAlert(newDeviceAlert('sam@example.org'))).toBe('sent')
    const [url,init]=fetch.mock.calls[0]
    expect(url).toBe('https://api.brevo.com/v3/smtp/email')
    expect(init.headers['api-key']).toBe('xkeysib-0123456789abcdef0123456789abcdef')
    expect(JSON.parse(init.body).to).toEqual([{email:'sam@example.org'}])
    expect(JSON.parse(init.body).sender).toEqual({name:'Reset to Sovereignty',email:'alerts@example.org'})
    fetch.mockResolvedValue(new Response('no',{status:401}))
    expect(await sendAlert(newDeviceAlert('sam@example.org'))).toBe('failed')
    fetch.mockRejectedValue(new Error('timeout'))
    expect(await sendAlert(newDeviceAlert('sam@example.org'))).toBe('failed')
    expect(logged(error)).not.toContain('sam@example.org')
    expect(logged(error)).not.toContain('xkeysib')
  })
})

describe('sign-in is never blocked by the device step',()=>{
  it('/auth/confirm still signs the person in when recording the device fails',async()=>{
    fake.mocks=false
    vi.stubEnv('DEPLOY_TARGET','production')
    fake.verify.mockResolvedValue({data:{user:USER,session:{}},error:null})
    fake.rpc.mockRejectedValue(new Error('down'))
    const r=await confirm(new NextRequest('https://site.test/auth/confirm?token_hash=abc&type=magiclink&next=%2Fadmin',{headers:headers()}))
    expect(r.status).toBe(307)
    expect(r.headers.get('location')).toBe('/admin')
  })
})
