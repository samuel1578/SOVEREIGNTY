import {describe,it,expect,afterEach,vi} from 'vitest'
import {NextRequest} from 'next/server'
import {proxy} from '@/proxy'

// SECURITY-REVIEW.md F-13, D29 — a preview deploy is password-protected; missing credentials fail closed.
const basic=(user:string,password:string)=>'Basic '+Buffer.from(`${user}:${password}`).toString('base64')
const request=(path='/',headers:Record<string,string>={})=>new NextRequest('https://demo.test'+path,{headers})
const preview=(user='client',password='secret')=>{
  vi.stubEnv('DEPLOY_TARGET','preview');vi.stubEnv('PREVIEW_AUTH_USER',user);vi.stubEnv('PREVIEW_AUTH_PASSWORD',password)
}
const allowed=(r:ReturnType<typeof proxy>)=>r.status===200&&r.headers.get('x-middleware-next')==='1'

afterEach(()=>vi.unstubAllEnvs())

describe('F-13 — preview Basic Auth', ()=>{
  it('refuses a request without the header, including pages, actions and static assets', ()=>{
    preview()
    for(const path of ['/','/sign-in?sent=1','/_next/static/chunk.js','/api/mock-images/x']){
      const r=proxy(request(path))
      expect(r.status).toBe(401)
      expect(r.headers.get('www-authenticate')).toBe('Basic realm="Preview"')
    }
  })
  it('refuses a wrong password or user', ()=>{
    preview()
    expect(proxy(request('/',{authorization:basic('client','wrong')})).status).toBe(401)
    expect(proxy(request('/',{authorization:basic('stranger','secret')})).status).toBe(401)
    expect(proxy(request('/',{authorization:'Basic not-base64!!'})).status).toBe(401)
  })
  it('lets the right credentials through', ()=>{
    preview()
    expect(allowed(proxy(request('/',{authorization:basic('client','secret')})))).toBe(true)
  })
  it('answers 503 to every request when a credential is missing or empty', ()=>{
    for(const [user,password] of [['','secret'],['client',''],['','']] as const){
      vi.unstubAllEnvs()
      vi.stubEnv('DEPLOY_TARGET','preview');vi.stubEnv('PREVIEW_AUTH_USER',user);vi.stubEnv('PREVIEW_AUTH_PASSWORD',password)
      for(const path of ['/','/_next/static/chunk.js','/api/progress']){
        expect(proxy(request(path,{authorization:basic('client','secret')})).status).toBe(503)
      }
    }
  })
  it('does not ask for a password on local or production', ()=>{
    for(const target of ['local','production']){
      vi.unstubAllEnvs();vi.stubEnv('DEPLOY_TARGET',target)
      expect(allowed(proxy(request('/')))).toBe(true)
    }
  })
})
