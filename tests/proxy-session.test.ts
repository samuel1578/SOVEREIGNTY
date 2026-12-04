import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest'
// PLAN.md Sprint 5.3 — proxy.ts with mocks off: the session is refreshed from verified claims, /account needs a
// signed-in user, /admin stays closed until Sprint 5.4, and the `rts-auth` UI hint follows the session.
const claims=vi.hoisted(()=>({sub:null as string|null,calls:0}))
vi.mock('@/lib/runtime-target',()=>({mocksOn:()=>false,reviewOn:()=>false}))
vi.mock('@supabase/ssr',()=>({createServerClient:()=>({auth:{getClaims:async()=>{claims.calls++;return {data:claims.sub?{claims:{sub:claims.sub}}:null,error:null}}}})}))
import {NextRequest} from 'next/server'
import {proxy} from '@/proxy'

const req=(path:string,cookie='')=>new NextRequest('https://site.test'+path,{headers:cookie?{cookie}:{}})
const hint=(r:Response)=>r.headers.get('set-cookie')?.match(/rts-auth=([^;]*)/)?.[1]
beforeEach(()=>{
  vi.stubEnv('DEPLOY_TARGET','production')
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL','https://made-up.supabase.co');vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY','made-up-publishable')
  claims.sub=null;claims.calls=0
})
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
  it('/admin stays closed until Sprint 5.4, even when signed in',async()=>{
    claims.sub='7b0c1c56-4b0e-4f6f-9d2a-000000000001'
    expect((await proxy(req('/admin/courses'))).headers.get('location')).toBe('https://site.test/admin/security')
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
