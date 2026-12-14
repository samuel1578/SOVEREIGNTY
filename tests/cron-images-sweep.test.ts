// @vitest-environment node
// scripts/cron-images-sweep.mjs (D53): the hPanel cron caller. Run as a real child process against a local server.
import {afterAll,beforeAll,describe,expect,it} from 'vitest'
import {createServer,type IncomingHttpHeaders,type Server} from 'node:http'
import {execFile,type ExecFileException} from 'node:child_process'
import {chmodSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import type {AddressInfo} from 'node:net'

const SCRIPT=join(__dirname,'..','scripts','cron-images-sweep.mjs')
const SECRET='a-long-made-up-cron-secret-for-the-script-test'
const dir=mkdtempSync(join(tmpdir(),'rts-cron-'))
const secretFile=join(dir,'cron-secret')
let server:Server
let base=''
const seen:{method?:string;headers:IncomingHttpHeaders}[]=[]

function run(...args:string[]){
  return new Promise<{code:number;out:string;err:string}>(resolve=>{
    // Only PATH: an hPanel cron job gets none of the app's environment either.
    const env={PATH:process.env.PATH??''} as unknown as NodeJS.ProcessEnv
    execFile(process.execPath,[SCRIPT,...args],{env,timeout:20_000,encoding:'utf8'},(e:ExecFileException|null,out:string,err:string)=>
      resolve({code:e?(typeof e.code==='number'?e.code:-1):0,out,err}))
  })
}

beforeAll(async()=>{
  writeFileSync(secretFile,SECRET+'\n')
  chmodSync(secretFile,0o600)
  server=createServer((req,res)=>{
    seen.push({method:req.method,headers:req.headers})
    const path=req.url??''
    if(path==='/redirect'){res.writeHead(307,{location:'https://elsewhere.example/'});return res.end()}
    if(path==='/off'){res.writeHead(404);return res.end()}
    if(path==='/broken'){res.writeHead(500,{'content-type':'application/json'});return res.end(`{"error":"sweep failed","echo":"${SECRET}"}`)}
    if(req.headers.authorization!==`Bearer ${SECRET}`){res.writeHead(401);return res.end()}
    res.writeHead(200,{'content-type':'application/json'})
    res.end('{"expired":2,"stuck":1,"cleaned":3,"failed":0}')
  })
  await new Promise<void>(r=>server.listen(0,'127.0.0.1',r))
  base=`http://127.0.0.1:${(server.address() as AddressInfo).port}`
})
afterAll(async()=>{
  await new Promise(r=>server.close(r))
  rmSync(dir,{recursive:true,force:true})
})

describe('scripts/cron-images-sweep.mjs',()=>{
  it('POSTs with the Bearer token from the file, prints the counts, exits 0, and never prints the secret',async()=>{
    seen.length=0
    const r=await run(secretFile,`${base}/api/cron/images-sweep`)
    expect(r.code).toBe(0)
    expect(seen).toHaveLength(1)
    expect(seen[0].method).toBe('POST')
    expect(seen[0].headers.authorization).toBe(`Bearer ${SECRET}`)
    expect(r.out).toMatch(/^\d{4}-\d\d-\d\dT.*images-sweep \{"expired":2,"stuck":1,"cleaned":3,"failed":0\}\n$/)
    expect(r.out+r.err).not.toContain(SECRET)
  })
  it('exits non-zero on 401, 404, 500 and a redirect, without printing the secret',async()=>{
    const wrong=join(dir,'wrong')
    writeFileSync(wrong,'not-the-secret')
    chmodSync(wrong,0o600)
    const r401=await run(wrong,`${base}/api/cron/images-sweep`)
    expect(r401.code).toBe(1)
    expect(r401.err).toContain('HTTP 401')
    for(const [path,status] of [['/off','404'],['/broken','500'],['/redirect','307']] as const){
      seen.length=0
      const r=await run(secretFile,base+path)
      expect(r.code).toBe(1)
      expect(r.err).toContain(`HTTP ${status}`)
      expect(r.out+r.err).not.toContain(SECRET)
      expect(seen).toHaveLength(1)   // the redirect is not followed
    }
  })
  it('exits non-zero on a network error',async()=>{
    const closed=createServer()
    await new Promise<void>(r=>closed.listen(0,'127.0.0.1',r))
    const port=(closed.address() as AddressInfo).port
    await new Promise(r=>closed.close(r))
    const r=await run(secretFile,`http://127.0.0.1:${port}/api/cron/images-sweep`)
    expect(r.code).toBe(3)
    expect(r.err).toContain('network error')
    expect(r.out+r.err).not.toContain(SECRET)
  })
  it('refuses bad arguments: missing, plain http to another host, a missing or empty secret file',async()=>{
    expect((await run()).code).toBe(2)
    expect((await run(secretFile)).code).toBe(2)
    expect((await run(secretFile,'http://example.com/api/cron/images-sweep')).code).toBe(2)
    expect((await run(join(dir,'nope'),`${base}/x`)).code).toBe(2)
    const empty=join(dir,'empty')
    writeFileSync(empty,'\n')
    chmodSync(empty,0o600)
    expect((await run(empty,`${base}/x`)).code).toBe(2)
  })
  it.skipIf(process.platform==='win32')('refuses a secret file readable by group or others (POSIX)',async()=>{
    for(const mode of [0o640,0o604]){
      chmodSync(secretFile,mode)
      seen.length=0
      const r=await run(secretFile,`${base}/api/cron/images-sweep`)
      expect(r.code).toBe(2)
      expect(r.err).toContain('chmod 600')
      expect(seen).toHaveLength(0)
    }
    chmodSync(secretFile,0o600)
  })
})
