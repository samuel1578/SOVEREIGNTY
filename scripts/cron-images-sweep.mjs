#!/usr/bin/env node
// D53 — calls POST /api/cron/images-sweep from a Hostinger hPanel cron job. Plain Node (18+), no dependencies.
//
//   node scripts/cron-images-sweep.mjs <secret-file> <sweep-url>
//
// <secret-file> holds CRON_SECRET and nothing else (a trailing newline is fine). It lives outside the deploy
// directory and must not be readable by group or others (chmod 600); on POSIX the script refuses it otherwise.
// <sweep-url> must be https (http only for localhost). hPanel cron jobs get none of the app's environment, so
// nothing here reads process.env. The secret is sent only in the Authorization header and is never printed.
//
// Prints one line: an ISO time and the JSON counts. Exit codes: 0 done; 1 the route answered non-2xx (or not
// JSON); 2 bad arguments or secret file; 3 network error or the 60-second timeout.
import {readFileSync,statSync} from 'node:fs'

const TIMEOUT_MS=60_000
const now=()=>new Date().toISOString()
function fail(code,message){
  console.error(`${now()} images-sweep: ${message}`)
  process.exit(code)
}

const [secretPath,rawUrl]=process.argv.slice(2)
if(!secretPath||!rawUrl)fail(2,'usage: node cron-images-sweep.mjs <secret-file> <sweep-url>')

let url
try{url=new URL(rawUrl)}catch{fail(2,'the sweep URL is not a valid URL')}
const local=['localhost','127.0.0.1','[::1]'].includes(url.hostname)
if(url.protocol!=='https:'&&!(url.protocol==='http:'&&local))fail(2,'the sweep URL must use https')

let stat
try{stat=statSync(secretPath)}catch(e){fail(2,`cannot read the secret file (${e.code??'error'})`)}
if(!stat.isFile())fail(2,'the secret file is not a regular file')
if(process.platform!=='win32'&&(stat.mode&0o044)!==0){
  fail(2,`the secret file is readable by group or others (mode ${(stat.mode&0o777).toString(8)}); run chmod 600 on it`)
}
let secret
try{secret=readFileSync(secretPath,'utf8').trim()}catch(e){fail(2,`cannot read the secret file (${e.code??'error'})`)}
if(!secret)fail(2,'the secret file is empty')
if(/\s/.test(secret))fail(2,'the secret file must hold one token with no spaces or line breaks inside it')

let response
try{
  response=await fetch(url,{
    method:'POST',
    headers:{authorization:`Bearer ${secret}`,accept:'application/json'},
    // A redirect would mean the URL is wrong; don't follow it with the token.
    redirect:'manual',
    signal:AbortSignal.timeout(TIMEOUT_MS),
  })
}catch(e){
  const timedOut=e?.name==='TimeoutError'||e?.name==='AbortError'
  fail(3,timedOut?`no answer within ${TIMEOUT_MS/1000} s`:`network error: ${e?.cause?.code??e?.message??'unknown'}`)
}

const text=await response.text().catch(()=>'')
if(!response.ok){
  const hint={401:' (wrong token: the file does not match CRON_SECRET)',404:' (CRON_SECRET is not set on the app, or the URL is wrong)'}[response.status]??''
  fail(1,`HTTP ${response.status}${hint}${text?`: ${text.slice(0,300).replaceAll(secret,'[secret]')}`:''}`)
}
let counts
try{counts=JSON.parse(text)}catch{fail(1,`HTTP ${response.status} but the answer is not JSON`)}
console.log(`${now()} images-sweep ${JSON.stringify(counts)}`)
