import {afterEach,describe,expect,it,vi} from 'vitest'
// PLAN.md Sprint 5.1 — GET /api/health: 200 when the environment meets the contract, 503 (naming nothing) when not.
const flags=vi.hoisted(()=>({mocks:true}))
vi.mock('next/server',async load=>({...await load<typeof import('next/server')>(),connection:async()=>{}}))
vi.mock('@/lib/runtime-target',async load=>({...await load<typeof import('@/lib/runtime-target')>(),mocksOn:()=>flags.mocks}))
import {GET} from '@/app/api/health/route'

afterEach(()=>{vi.unstubAllEnvs();flags.mocks=true;vi.restoreAllMocks()})

describe('GET /api/health',()=>{
  it('returns 200 in mock mode, uncached',async()=>{
    const r=await GET()
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual({status:'ok'})
    expect(r.headers.get('cache-control')).toBe('no-store')
  })
  it('returns 200 with mocks off when the required variables are set',async()=>{
    flags.mocks=false
    vi.stubEnv('DEPLOY_TARGET','production');vi.stubEnv('NEXT_PUBLIC_SITE_URL','https://example.org');vi.stubEnv('RATE_LIMIT_SALT','made-up-salt-0123456789')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL','https://made-up.supabase.co');vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY','sb_publishable_made-up-1234');vi.stubEnv('SUPABASE_SECRET_KEY','sb_secret_made-up-5678')
    vi.stubEnv('R2_ACCOUNT_ID','made-up-account');vi.stubEnv('R2_ENDPOINT','https://made-up-account.r2.cloudflarestorage.com')
    vi.stubEnv('R2_ACCESS_KEY_ID','made-up-access-key');vi.stubEnv('R2_SECRET_ACCESS_KEY','made-up-secret-key')
    vi.stubEnv('R2_BUCKET_IMAGES','made-up-images');vi.stubEnv('R2_BUCKET_AUDIO','made-up-audio')
    vi.stubEnv('REVALIDATE_SECRET','made-up-revalidate-secret')
    expect((await GET()).status).toBe(200)
  })
  it('returns 503 with mocks off and a required variable missing, and names nothing in the response',async()=>{
    flags.mocks=false
    const log=vi.spyOn(console,'error').mockImplementation(()=>{})
    vi.stubEnv('DEPLOY_TARGET','production');vi.stubEnv('NEXT_PUBLIC_SITE_URL','https://example.org');vi.stubEnv('RATE_LIMIT_SALT','')
    const r=await GET()
    expect(r.status).toBe(503)
    const body=await r.text()
    expect(body).toBe(JSON.stringify({status:'unavailable'}))
    expect(String(log.mock.calls[0])).toContain('RATE_LIMIT_SALT missing')
  })
})
