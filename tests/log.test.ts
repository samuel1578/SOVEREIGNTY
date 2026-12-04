import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest'
// PLAN.md Sprint 5.1 (logging) — an unexpected error is logged under its reference with no personal data:
// no emails, names, tokens, message text, query parameters or signed URLs.
import {result} from '@/lib/services/store'
import {scrub} from '@/lib/log'

const EMAIL='sam.person@example.com'
const JWT='eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dBjftJeZ4CVPmB92K27uhbUJU1p1r_wW1gFWFOEjXk'
const SECRET='sb_secret_4f9a8b7c6d5e4f3a2b1c0d9e'
const SIGNED='https://acct.r2.cloudflarestorage.com/originals/abc.jpg?X-Amz-Signature=9f86d081884c7d659a2feaa0c55ad015&X-Amz-Credential=AKIAEXAMPLE'
const NAME='Samuel Person'

describe('logged errors carry no personal data',()=>{
  const log=vi.spyOn(console,'error')
  beforeEach(()=>{log.mockReset().mockImplementation(()=>{})})
  afterEach(()=>{log.mockReset()})
  it('a thrown error with an email, token, signed URL and quoted name: none reach the log, the reference does',async()=>{
    const e=Object.assign(new Error(`insert failed for ${EMAIL} with Bearer ${JWT} key ${SECRET} url ${SIGNED} name "${NAME}" Key (email)=(${EMAIL}) violates "profiles_email_key"`),{code:'23505',cause:new Error(EMAIL),extra:EMAIL})
    const r=await result(()=>{throw e})
    if(r.ok)throw Error('expected a failure')
    const ref=r.error.match(/Reference ([0-9a-f]{8})/)![1]
    expect(log).toHaveBeenCalledTimes(1)
    const logged=JSON.stringify(log.mock.calls[0])
    expect(logged).toContain(ref)
    for(const secret of [EMAIL,'sam.person',JWT,'eyJhbGciOiJIUzI1NiJ9',SECRET,'X-Amz-Signature','9f86d081884c7d659a2feaa0c55ad015','AKIAEXAMPLE',NAME,'Samuel'])expect(logged).not.toContain(secret)
    // Still useful: the class, the Postgres code, the constraint name, the host and path of the URL.
    expect(logged).toContain('23505')
    expect(logged).toContain('profiles_email_key')
    expect(logged).toContain('acct.r2.cloudflarestorage.com/originals/abc.jpg')
  })
  it('a thrown string is not logged at all',async()=>{
    await result(()=>{throw `token ${JWT} for ${EMAIL}`})
    const logged=JSON.stringify(log.mock.calls[0])
    expect(logged).not.toContain(EMAIL)
    expect(logged).not.toContain(JWT)
  })
  it('scrub keeps ordinary text',()=>{
    expect(scrub('relation "lesson_progress" does not exist')).toBe('relation "lesson_progress" does not exist')
    expect(scrub('connect ECONNREFUSED')).toBe('connect ECONNREFUSED')
  })
})
