import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest'
// Sprint 5.2 follow-up (migration 0005) — with mocks off, limits are counted by private.rate_limit_hit through the
// service client; keys are salted hashes; a failing database falls back to memory instead of letting everything through.
const db=vi.hoisted(()=>({rpc:vi.fn()}))
vi.mock('@/lib/runtime-target',()=>({mocksOn:()=>false,reviewOn:()=>false}))
vi.mock('@/lib/supabase/service',()=>({serviceClient:()=>({rpc:db.rpc})}))
import {LIMITS,limit,limitCaller,resetRateLimits} from '@/lib/rate-limit'

beforeEach(()=>{
  vi.stubEnv('RATE_LIMIT_SALT','test-salt-0123456789abcdef')
  vi.stubEnv('DEPLOY_TARGET','production')
  db.rpc.mockReset();resetRateLimits()
  vi.spyOn(console,'error').mockImplementation(()=>{})
})
afterEach(()=>{vi.unstubAllEnvs();vi.restoreAllMocks()})

describe('shared rate limits (mocks off)',()=>{
  it('calls rate_limit_hit with a hashed key, the max and the window in seconds',async()=>{
    db.rpc.mockResolvedValue({data:true,error:null})
    await limit('progress',['member-id-123'])
    expect(db.rpc).toHaveBeenCalledTimes(1)
    const [fn,args]=db.rpc.mock.calls[0]
    expect(fn).toBe('rate_limit_hit')
    expect(args).toEqual({key:expect.stringMatching(/^[A-Za-z0-9_-]{43}$/),max:LIMITS.progress.max,window_seconds:60})
    expect(JSON.stringify(args)).not.toContain('member-id-123')
  })
  it('refuses when the database says the limit is passed',async()=>{
    db.rpc.mockResolvedValue({data:false,error:null})
    await expect(limit('progress',['m'])).rejects.toThrow('Too many attempts. Please try again later.')
  })
  it('sign-up checks the email and the address; with no address, only the email',async()=>{
    db.rpc.mockResolvedValue({data:true,error:null})
    await limitCaller('signUp','Sam@Example.org','203.0.113.7')
    expect(db.rpc).toHaveBeenCalledTimes(2)
    db.rpc.mockClear()
    await limitCaller('signUp','Sam@Example.org',undefined)
    expect(db.rpc).toHaveBeenCalledTimes(1)
    expect(db.rpc.mock.calls[0][1]).toMatchObject({max:LIMITS.signUpEmail.max})
  })
  it('the same email gives the same key however it is written',async()=>{
    db.rpc.mockResolvedValue({data:true,error:null})
    await limitCaller('contact','  Sam@Example.ORG ',undefined)
    await limitCaller('contact','sam@example.org',undefined)
    expect(db.rpc.mock.calls[0][1].key).toBe(db.rpc.mock.calls[1][1].key)
  })
  it('a database error falls back to the in-memory count, and is logged',async()=>{
    db.rpc.mockResolvedValue({data:null,error:{code:'PGRST202',message:'x'}})
    for(let n=0;n<LIMITS.progress.max;n++)await limit('progress',['m'])
    await expect(limit('progress',['m'])).rejects.toThrow('Too many attempts')
    expect(console.error).toHaveBeenCalled()
  })
})
