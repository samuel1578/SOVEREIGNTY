import {describe,expect,it} from 'vitest'
import {readFileSync,readdirSync,statSync} from 'node:fs'
import {join} from 'node:path'
// PLAN.md Sprint 5.1 — the environment contract (lib/env.ts). No value is ever needed: every test uses made-up ones.
import {ENV,SPRINTS,BACKEND_SPRINT,checkEnv,isRequired,type EnvName} from '@/lib/env'

const read=(p:string)=>readFileSync(p,'utf8')
const exampleNames=()=>[...read('.env.example').matchAll(/^([A-Z][A-Z0-9_]*)=/gm)].map(m=>m[1])
/** Every source file under these folders. */
function sources(dirs:string[]):string[]{
  const out:string[]=[]
  const walk=(d:string)=>{for(const f of readdirSync(d)){const p=join(d,f);if(statSync(p).isDirectory())walk(p);else if(/\.(ts|tsx|mjs)$/.test(f))out.push(p)}}
  dirs.forEach(walk)
  return out
}
const CODE=[...sources(['app','components','lib']),'proxy.ts','next.config.mjs']
/** Names that look like credentials. */
const SECRETISH=/SECRET|PASSWORD|SALT|TOKEN|PRIVATE|API_KEY|ACCESS_KEY|WEBHOOK/

describe('env contract',()=>{
  it('.env.example lists exactly the contract, with no values',()=>{
    expect(exampleNames().sort()).toEqual(ENV.map(v=>v.name).sort())
    expect(read('.env.example')).not.toMatch(/^[A-Z][A-Z0-9_]*=\S/m)
  })
  it('no secret has a NEXT_PUBLIC_ name, and every credential-like name is a server secret',()=>{
    for(const v of ENV){
      if(v.secret)expect(v.name.startsWith('NEXT_PUBLIC_'),v.name).toBe(false)
      if(v.secret)expect(v.scope,v.name).toBe('server')
      expect(v.scope==='public',v.name).toBe(v.name.startsWith('NEXT_PUBLIC_'))
      if(SECRETISH.test(v.name))expect(v.secret,v.name).toBe(true)
    }
    for(const name of exampleNames())if(SECRETISH.test(name))expect(name.startsWith('NEXT_PUBLIC_'),name).toBe(false)
  })
  it('every process.env name the code reads is in the contract',()=>{
    const allowed=new Set<string>([...ENV.map(v=>v.name),'RTS_BUILD_TARGET','NODE_ENV'])
    const used=new Set(CODE.flatMap(f=>[...read(f).matchAll(/process\.env\.([A-Z][A-Z0-9_]*)/g)].map(m=>m[1])))
    for(const name of used)expect(allowed.has(name),name).toBe(true)
  })
  it('the single R2 bucket variable is gone',()=>{
    for(const f of [...CODE,'.env.example'])expect(read(f),f).not.toMatch(/R2_BUCKET(?![_A-Z])/)
  })
  it('server-only modules are marked and never imported by client code',()=>{
    for(const f of ['lib/env.ts','lib/rate-limit.ts','lib/log.ts'])expect(read(f).startsWith("import 'server-only'"),f).toBe(true)
    const client=CODE.filter(f=>/^\s*['"]use client['"]/.test(read(f)))
    expect(client.length).toBeGreaterThan(0)
    for(const f of client)expect(read(f),f).not.toMatch(/from ['"](@\/lib\/(env|rate-limit|log)|\.\.?\/(\.\.\/)*(lib\/)?(env|rate-limit|log))['"]/)
  })
})

describe('env checks (made-up values)',()=>{
  const prod={mocks:false,target:'production'} as const
  const names=(p:ReturnType<typeof checkEnv>)=>p.map(x=>`${x.name} ${x.problem}`)
  it('mock mode needs nothing',()=>{
    expect(checkEnv({DEPLOY_TARGET:'local'},{mocks:true,target:'local'})).toEqual([])
  })
  it(`with mocks off at ${BACKEND_SPRINT}, only the variables of reached sprints are required`,()=>{
    const required=ENV.filter(v=>isRequired(v,prod)).map(v=>v.name).sort()
    const reached=['NEXT_PUBLIC_SITE_URL','NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY','NEXT_PUBLIC_SUPABASE_URL','R2_ACCESS_KEY_ID','R2_ACCOUNT_ID','R2_BUCKET_AUDIO','R2_BUCKET_IMAGES','R2_ENDPOINT','R2_SECRET_ACCESS_KEY','RATE_LIMIT_SALT','REVALIDATE_SECRET','SUPABASE_SECRET_KEY']
    expect(required).toEqual(reached)
    expect(names(checkEnv({DEPLOY_TARGET:'production'},prod)).sort()).toEqual(reached.map(n=>`${n} missing`))
    expect(checkEnv({DEPLOY_TARGET:'production',NEXT_PUBLIC_SITE_URL:'https://example.org',RATE_LIMIT_SALT:'0123456789abcdef',
      NEXT_PUBLIC_SUPABASE_URL:'https://made-up.supabase.co',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_made-up-1234',SUPABASE_SECRET_KEY:'sb_secret_made-up-5678',
      R2_ACCOUNT_ID:'made-up-account',R2_ENDPOINT:'https://made-up-account.r2.cloudflarestorage.com',R2_ACCESS_KEY_ID:'made-up-access-key',
      R2_SECRET_ACCESS_KEY:'made-up-secret-key',R2_BUCKET_IMAGES:'made-up-images',R2_BUCKET_AUDIO:'made-up-audio',REVALIDATE_SECRET:'made-up-revalidate-secret'},prod)).toEqual([])
  })
  it('later sprints add their variables',()=>{
    const at=(sprint:typeof SPRINTS[number])=>ENV.filter(v=>isRequired(v,{...prod,sprint})).map(v=>v.name)
    expect(at('5.2')).toEqual(expect.arrayContaining(['NEXT_PUBLIC_SUPABASE_URL','NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY','SUPABASE_SECRET_KEY']))
    expect(at('5.6')).toEqual(expect.arrayContaining(['R2_ACCOUNT_ID','R2_ENDPOINT','R2_ACCESS_KEY_ID','R2_SECRET_ACCESS_KEY','R2_BUCKET_IMAGES']))
    expect(at('5.6')).not.toContain('R2_BUCKET_AUDIO')
    expect(at('5.8')).toEqual(expect.arrayContaining(['R2_BUCKET_AUDIO','REVALIDATE_SECRET']))
    expect(at('5.14')).not.toContain('NEXT_PUBLIC_ANALYTICS_ID')
    // DEPLOY_TARGET and the preview credentials stay with lib/env-guard.mjs.
    for(const n of ['DEPLOY_TARGET','PREVIEW_AUTH_USER','PREVIEW_AUTH_PASSWORD'] as EnvName[])expect(at('5.14')).not.toContain(n)
  })
  it.each([
    ['NEXT_PUBLIC_SITE_URL','http://example.org'],
    ['R2_ENDPOINT','not a url'],
    ['R2_BUCKET_AUDIO','Audio_Bucket'],
    ['R2_BUCKET_IMAGES','x'],
    ['RATE_LIMIT_SALT','short'],
    ['ALERT_EMAIL_TO','owner'],
    ['DEPLOY_TARGET','Production'],
    ['TRUSTED_PROXY_HOPS','two'],
    ['TRUSTED_PROXY_HOPS','9'],
  ] as [EnvName,string][])('a malformed %s is reported even when not yet required',(name,value)=>{
    expect(names(checkEnv({DEPLOY_TARGET:'local',[name]:value},{mocks:true,target:'local'}))).toContain(`${name} invalid`)
  })
  it('http://localhost is accepted only for local',()=>{
    expect(checkEnv({NEXT_PUBLIC_SITE_URL:'http://localhost:3000'},{mocks:true,target:'local'})).toEqual([])
    expect(names(checkEnv({NEXT_PUBLIC_SITE_URL:'http://localhost:3000'},prod))).toContain('NEXT_PUBLIC_SITE_URL invalid')
  })
  it('a secret pasted into a public variable is caught, by prefix or by value',()=>{
    expect(names(checkEnv({NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'sb_secret_abcdefgh12345678'},{mocks:true,target:'local'}))).toContain('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY secret-in-public')
    expect(names(checkEnv({NEXT_PUBLIC_ANALYTICS_ID:'same-value-1234',RATE_LIMIT_SALT:'same-value-1234'},{mocks:true,target:'local'}))).toContain('NEXT_PUBLIC_ANALYTICS_ID secret-in-public')
  })
  it('a problem names the variable, never the value',()=>{
    const value='sb_secret_DO-NOT-PRINT-ME-12345'
    const out=JSON.stringify(checkEnv({NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:value,R2_BUCKET_AUDIO:'DO_NOT_PRINT'},prod))
    expect(out).not.toContain('DO-NOT-PRINT')
    expect(out).not.toContain('DO_NOT_PRINT')
  })
})
