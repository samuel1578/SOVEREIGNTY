import {describe,it,expect,vi,afterEach} from 'vitest'
import {NextRequest} from 'next/server'
// POST /auth/signout: Supabase's signOut on the server, every auth cookie deleted (chunked ones included), 303 to / with
// no-store; GET and HEAD are 405, so a prefetch can never sign anyone out; other origins are refused.
const sb=vi.hoisted(()=>({signOut:vi.fn<(o?:unknown)=>Promise<{error:unknown}>>(async()=>({error:null})),mocks:false}))
vi.mock('@/lib/runtime-target',async orig=>({...await orig<typeof import('@/lib/runtime-target')>(),mocksOn:()=>sb.mocks}))
vi.mock('@/lib/supabase/server',()=>({userClient:async()=>({auth:{signOut:sb.signOut}})}))
vi.mock('@/lib/log',()=>({logError:vi.fn()}))
import {POST,GET,HEAD} from '@/app/auth/signout/route'
import {isAuthCookie} from '@/lib/sign-out'

const SITE='http://localhost:3000'
const COOKIES=['sb-abcd-auth-token=x','sb-abcd-auth-token.0=a','sb-abcd-auth-token.1=b','sb-abcd-auth-token-code-verifier=v','rts-auth=1','rts-staff=owner','rts-review=member','rts-theme=Dark','other=1'].join('; ')
const req=(headers:Record<string,string>,method='POST')=>new NextRequest(SITE+'/auth/signout',{method,headers:{cookie:COOKIES,...headers}})
const cleared=(r:Response)=>r.headers.getSetCookie().filter(c=>/Max-Age=0/.test(c)).map(c=>c.split('=')[0]).sort()
afterEach(()=>{vi.clearAllMocks();sb.mocks=false})

describe('POST /auth/signout',()=>{
  it('signs out on the server, deletes every auth cookie (chunks too), 303 to / with no-store',async()=>{
    const r=await POST(req({origin:SITE}))
    expect(sb.signOut).toHaveBeenCalledWith({scope:'local'})
    expect(r.status).toBe(303)
    expect(r.headers.get('location')).toBe('/')
    expect(r.headers.get('cache-control')).toMatch(/no-store/)
    expect(cleared(r)).toEqual(['rts-auth','rts-review','rts-staff','sb-abcd-auth-token','sb-abcd-auth-token-code-verifier','sb-abcd-auth-token.0','sb-abcd-auth-token.1'])
    for(const c of r.headers.getSetCookie())expect(c).toMatch(/Path=\/;/)
  })
  it('leaves other cookies alone',()=>{
    for(const n of ['rts-theme','other','sb-abcd-other','xsb-abcd-auth-token'])expect(isAuthCookie(n),n).toBe(false)
  })
  it('still clears this browser when Supabase fails',async()=>{
    sb.signOut.mockRejectedValueOnce(new Error('network'))
    const r=await POST(req({origin:SITE}))
    expect(r.status).toBe(303)
    expect(cleared(r)).toContain('sb-abcd-auth-token.0')
  })
  it('a same-origin Referer is accepted when Origin is missing',async()=>{
    expect((await POST(req({referer:SITE+'/account'}))).status).toBe(303)
  })
  it('mock mode: no Supabase call, the review identity is still cleared',async()=>{
    sb.mocks=true
    const r=await POST(req({origin:SITE}))
    expect(sb.signOut).not.toHaveBeenCalled()
    expect(cleared(r)).toContain('rts-review')
  })
  it('a cross-origin POST is refused and changes nothing',async()=>{
    for(const h of [{origin:'https://evil.example'},{origin:'null'},{referer:'https://evil.example/x'},{}] as Record<string,string>[]){
      const r=await POST(req(h))
      expect(r.status,JSON.stringify(h)).toBe(403)
      expect(r.headers.getSetCookie()).toEqual([])
    }
    expect(sb.signOut).not.toHaveBeenCalled()
  })
  it('GET and HEAD are 405, so a prefetch or a link can never sign out',async()=>{
    for(const f of [GET,HEAD]){
      const r=await f()
      expect(r.status).toBe(405)
      expect(r.headers.get('allow')).toBe('POST')
      expect(r.headers.getSetCookie()).toEqual([])
    }
    expect(sb.signOut).not.toHaveBeenCalled()
  })
})
