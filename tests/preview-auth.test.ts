import {describe,it,expect,afterEach,vi} from 'vitest'
import {NextRequest} from 'next/server'
import {proxy} from '@/proxy'

// SECURITY-REVIEW.md F-13, D29 — a preview deploy is password-protected; missing credentials fail closed.
const basic=(user:string,password:string)=>'Basic '+Buffer.from(`${user}:${password}`).toString('base64')
const request=(path='/',headers:Record<string,string>={})=>new NextRequest('https://demo.test'+path,{headers})
const preview=(user='client',password='secret')=>{
  vi.stubEnv('DEPLOY_TARGET','preview');vi.stubEnv('PREVIEW_AUTH_USER',user);vi.stubEnv('PREVIEW_AUTH_PASSWORD',password)
}
const allowed=(r:Awaited<ReturnType<typeof proxy>>)=>r.status===200&&r.headers.get('x-middleware-next')==='1'

afterEach(()=>vi.unstubAllEnvs())

describe('F-13 — preview Basic Auth', ()=>{
  it('refuses a request without the header, including pages, actions and static assets', async()=>{
    preview()
    for(const path of ['/','/sign-in?sent=1','/_next/static/chunk.js','/api/mock-images/x']){
      const r=(await proxy(request(path)))
      expect(r.status).toBe(401)
      expect(r.headers.get('www-authenticate')).toBe('Basic realm="Preview"')
    }
  })
  it('refuses a wrong password or user', async()=>{
    preview()
    expect((await proxy(request('/',{authorization:basic('client','wrong')}))).status).toBe(401)
    expect((await proxy(request('/',{authorization:basic('stranger','secret')}))).status).toBe(401)
    expect((await proxy(request('/',{authorization:'Basic not-base64!!'}))).status).toBe(401)
  })
  it('lets the right credentials through', async()=>{
    preview()
    expect(allowed((await proxy(request('/',{authorization:basic('client','secret')}))))).toBe(true)
  })
  it('answers 503 to every request when a credential is missing or empty', async()=>{
    for(const [user,password] of [['','secret'],['client',''],['','']] as const){
      vi.unstubAllEnvs()
      vi.stubEnv('DEPLOY_TARGET','preview');vi.stubEnv('PREVIEW_AUTH_USER',user);vi.stubEnv('PREVIEW_AUTH_PASSWORD',password)
      for(const path of ['/','/_next/static/chunk.js','/api/progress']){
        expect((await proxy(request(path,{authorization:basic('client','secret')}))).status).toBe(503)
      }
    }
  })
  it('does not ask for a password on local or production', async()=>{
    for(const target of ['local','production']){
      vi.unstubAllEnvs();vi.stubEnv('DEPLOY_TARGET',target)
      expect(allowed((await proxy(request('/'))))).toBe(true)
    }
  })
})
