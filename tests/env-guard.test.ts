import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest'
import {readFileSync} from 'node:fs'
import {deployGuardError} from '@/lib/env-guard.mjs'
import {MAX_IMAGE_PIXELS} from '@/lib/image-upload'

// PLAN.md Sprint 0.2, SECURITY-REVIEW.md F-04 — the guard fails closed.
describe('deploy guard', ()=>{
  it('fails when DEPLOY_TARGET is missing, with the valid values in the message', ()=>{
    for(const env of [{},{DEPLOY_TARGET:''},{NEXT_PUBLIC_REVIEW:'1',NEXT_PUBLIC_USE_MOCKS:'true'},{NEXT_PUBLIC_USE_MOCKS:'false'}])
      expect(deployGuardError(env)).toMatch(/DEPLOY_TARGET is missing.*local, preview, production/)
  })
  it('fails on any other value', ()=>{
    for(const t of ['Production','prod','production ',' production','PREVIEW','staging','constructor','1'])
      expect(deployGuardError({DEPLOY_TARGET:t})).toMatch(/Refusing/)
  })
  it('fails production with review or mocks on, and names them', ()=>{
    expect(deployGuardError({DEPLOY_TARGET:'production',NEXT_PUBLIC_REVIEW:'1'})).toMatch(/NEXT_PUBLIC_REVIEW/)
    expect(deployGuardError({DEPLOY_TARGET:'production',NEXT_PUBLIC_USE_MOCKS:'true'})).toMatch(/NEXT_PUBLIC_USE_MOCKS/)
    const both=deployGuardError({DEPLOY_TARGET:'production',NEXT_PUBLIC_REVIEW:'1',NEXT_PUBLIC_USE_MOCKS:'true'})
    expect(both).toMatch(/NEXT_PUBLIC_REVIEW/);expect(both).toMatch(/NEXT_PUBLIC_USE_MOCKS/)
  })
  it('passes a clean production build, and local or preview with review on', ()=>{
    expect(deployGuardError({DEPLOY_TARGET:'production'})).toBeNull()
    expect(deployGuardError({DEPLOY_TARGET:'production',NEXT_PUBLIC_USE_MOCKS:'false'})).toBeNull()
    expect(deployGuardError({DEPLOY_TARGET:'local',NEXT_PUBLIC_REVIEW:'1',NEXT_PUBLIC_USE_MOCKS:'true'})).toBeNull()
    expect(deployGuardError({DEPLOY_TARGET:'preview',NEXT_PUBLIC_REVIEW:'1',NEXT_PUBLIC_USE_MOCKS:'true',PREVIEW_AUTH_USER:'client',PREVIEW_AUTH_PASSWORD:'secret'})).toBeNull()
  })
  it('fails closed on preview when either Basic Auth credential is missing or empty', ()=>{
    const cases=[
      {DEPLOY_TARGET:'preview'},
      {DEPLOY_TARGET:'preview',PREVIEW_AUTH_USER:'client'},
      {DEPLOY_TARGET:'preview',PREVIEW_AUTH_PASSWORD:'secret'},
      {DEPLOY_TARGET:'preview',PREVIEW_AUTH_USER:'',PREVIEW_AUTH_PASSWORD:'secret'},
      {DEPLOY_TARGET:'preview',PREVIEW_AUTH_USER:'client',PREVIEW_AUTH_PASSWORD:'  '},
    ]
    for(const env of cases)expect(deployGuardError(env)).toMatch(/DEPLOY_TARGET=preview.*PREVIEW_AUTH_(USER|PASSWORD)/)
    expect(deployGuardError({DEPLOY_TARGET:'preview',PREVIEW_AUTH_USER:'client'})).toMatch(/PREVIEW_AUTH_PASSWORD/)
    expect(deployGuardError({DEPLOY_TARGET:'preview',PREVIEW_AUTH_PASSWORD:'secret'})).toMatch(/PREVIEW_AUTH_USER/)
  })
  it('next.config.mjs runs the guard and fixes the flags at build time', ()=>{
    const src=readFileSync('next.config.mjs','utf8')
    expect(src).toMatch(/deployGuardError\(process\.env\)/)
    for(const k of ['RTS_BUILD_TARGET: process.env.DEPLOY_TARGET',"NEXT_PUBLIC_USE_MOCKS: process.env.NEXT_PUBLIC_USE_MOCKS ?? ''","NEXT_PUBLIC_REVIEW: process.env.NEXT_PUBLIC_REVIEW ?? ''"])expect(src).toContain(k)
    expect(Number(src.match(/imgOptMaxInputPixels: ([\d_]+)/)![1].replaceAll('_',''))).toBe(MAX_IMAGE_PIXELS)
  })
})

/** Loads the real modules with a build environment and a (possibly different) running environment. */
async function load(build:{target?:string;mocks?:string;review?:string},run:string|undefined){
  vi.resetModules()
  vi.stubEnv('RTS_BUILD_TARGET',build.target);vi.stubEnv('NEXT_PUBLIC_USE_MOCKS',build.mocks);vi.stubEnv('NEXT_PUBLIC_REVIEW',build.review)
  vi.stubEnv('DEPLOY_TARGET',run)
  return {config:await import('@/lib/config'),store:await import('@/lib/services/store'),auth:await import('@/lib/services/auth'),onboarding:await import('@/lib/services/onboarding'),admin:await import('@/lib/services/admin'),media:await import('@/lib/services/media'),proxy:await import('@/proxy')}
}
const on={mocks:'true',review:'1'}

describe('mocks and review flags', ()=>{
  afterEach(()=>{vi.unstubAllEnvs();vi.resetModules()})
  it('are off unless explicitly on', async()=>{
    for(const mocks of [undefined,'','1','TRUE','yes','false'])expect((await load({target:'preview',mocks,review:'1'},'preview')).config).toMatchObject({USE_MOCKS:false,REVIEW:false})
    expect((await load({target:'preview',...on},'preview')).config).toMatchObject({USE_MOCKS:true,REVIEW:true})
  })
  it('are off in a build that is not local or preview', async()=>{
    for(const target of [undefined,'','production','prod'])expect((await load({target,...on},'local')).config).toMatchObject({USE_MOCKS:false,REVIEW:false})
  })
})

describe('runtime check: a preview build started in another environment', ()=>{
  beforeEach(()=>{vi.resetModules()})
  afterEach(()=>{vi.unstubAllEnvs();vi.resetModules()})
  const cookies={'rts-review':'owner','rts-mfa':'owner','rts-enrolled-owner':'1'}
  it.each([undefined,'','production','prod','Preview'])('DEPLOY_TARGET=%s: the owner cookies do nothing', async run=>{
    const {store,auth,onboarding,admin,media,proxy}=await load({target:'preview',...on},run)
    const ctx={cookies:{...cookies},mockError:false,writes:[]}
    await store.runWith(ctx,async()=>{
      expect(store.identity()).toBe('visitor')
      expect(store.secure()).toBe(false)
      expect(store.mfaEnrolled()).toBe(false)
      expect((await admin.getWorkspace()).ok).toBe(false)
      expect((await auth.switchIdentity('owner')).ok).toBe(false)
      expect((await auth.verifyMfa('123456')).ok).toBe(false)
      expect((await onboarding.confirmSignUp('x')).ok).toBe(false)
      expect(await media.putMockImage('x',async()=>new ArrayBuffer(1))).toBe('forbidden')
    })
    expect(ctx.writes).toEqual([])
    const {NextRequest}=await import('next/server')
    const r=await proxy.proxy(new NextRequest('https://site.test/admin',{headers:{cookie:'rts-review=owner; rts-mfa=owner'}}))
    expect(r.headers.get('location')).toBe('https://site.test/admin/security')
  })
  it.each(['local','preview'])('DEPLOY_TARGET=%s: review works', async run=>{
    const {store}=await load({target:'preview',...on},run)
    store.runWith({cookies,mockError:false,writes:[]},()=>{expect(store.identity()).toBe('owner');expect(store.secure()).toBe(true)})
  })
})
