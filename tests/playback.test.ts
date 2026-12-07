import {afterEach,describe,expect,it,vi} from 'vitest'
// PLAN.md Sprint 5.10 — signed playback (B3c, S4.P3): the URL is a five-minute presigned GET, and the player
// knows when to ask for another. Nothing here needs a database; the permission question is in the pgTAP test.
import {presignGet} from '@/lib/r2'
import {PLAYBACK_SECONDS,REFRESH_LEAD_SECONDS,needsFreshUrl} from '@/lib/playback'
import {progressBody} from '@/lib/schemas/public'

const set=()=>{
  vi.stubEnv('R2_ACCOUNT_ID','0123456789abcdef0123456789abcdef')
  vi.stubEnv('R2_ENDPOINT','https://0123456789abcdef0123456789abcdef.r2.cloudflarestorage.com')
  vi.stubEnv('R2_BUCKET_AUDIO','rts-audio')
  vi.stubEnv('R2_ACCESS_KEY_ID','AKIAEXAMPLE123456789')
  vi.stubEnv('R2_SECRET_ACCESS_KEY','do-not-print-this-secret-value')
}
afterEach(()=>vi.unstubAllEnvs())

describe('presignGet',()=>{
  it('signs a GET for one object, inline, for five minutes',()=>{
    set()
    const key='audio/00000000-0000-4000-d000-000000000001.mp3'
    const url=presignGet(key)
    expect(url.startsWith('https://0123456789abcdef0123456789abcdef.r2.cloudflarestorage.com/rts-audio/'+key+'?')).toBe(true)
    expect(url).toContain('X-Amz-Expires='+PLAYBACK_SECONDS)
    expect(url).toContain('response-content-disposition=inline')
    expect(url).toContain('X-Amz-SignedHeaders=host')
    expect(url).toMatch(/X-Amz-Signature=[0-9a-f]{64}$/)
    expect(url).not.toContain('do-not-print-this-secret-value')
  })
  it('binds the signature to the key and the expiry',()=>{
    set()
    const key='audio/one.mp3'
    expect(presignGet(key,60)).not.toBe(presignGet(key,120))
    expect(presignGet(key,60)).not.toBe(presignGet('audio/two.mp3',60))
  })
  it('names a missing variable, never a value',()=>{
    set()
    vi.stubEnv('R2_SECRET_ACCESS_KEY','')
    expect(()=>presignGet('audio/x.mp3')).toThrow(/R2_SECRET_ACCESS_KEY missing/)
    try{presignGet('audio/x.mp3')}catch(e){expect(String(e)).not.toContain('do-not-print')}
  })
})

describe('needsFreshUrl',()=>{
  it('is false before the refresh point and true at or after it',()=>{
    const issued=1_000_000,at=issued+PLAYBACK_SECONDS*1000
    expect(needsFreshUrl(at,issued)).toBe(false)
    expect(needsFreshUrl(at,at-REFRESH_LEAD_SECONDS*1000-1)).toBe(false)
    expect(needsFreshUrl(at,at-REFRESH_LEAD_SECONDS*1000)).toBe(true)
    expect(needsFreshUrl(at,at)).toBe(true)
    expect(needsFreshUrl(at,at+1)).toBe(true)
  })
  it('does not refresh before any URL has been issued',()=>{
    expect(needsFreshUrl(0,Date.now())).toBe(false)
  })
})

describe('the progress beacon body',()=>{
  it('accepts a lesson or a free-audio position, never both and never neither',()=>{
    expect(progressBody.safeParse({lessonId:'l1',positionSeconds:12.5}).success).toBe(true)
    expect(progressBody.safeParse({audioId:'a1',positionSeconds:12.5,completed:true}).success).toBe(true)
    expect(progressBody.safeParse({lessonId:'l1',audioId:'a1',positionSeconds:1}).success).toBe(false)
    expect(progressBody.safeParse({positionSeconds:1}).success).toBe(false)
    expect(progressBody.safeParse({audioId:'a1',positionSeconds:-1}).success).toBe(false)
    expect(progressBody.safeParse({audioId:'a1',positionSeconds:1,memberId:'owner'}).success).toBe(false)
  })
})
