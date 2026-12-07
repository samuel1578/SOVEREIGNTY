import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest'
// SECURITY-REVIEW.md §8 S-02 — the server-side copy out of uploads/ is bound to the ETag of the bytes that were checked,
// and stores the sniffed type instead of the browser's Content-Type. Both headers are signed, so R2 sees exactly them.
import {copyObject} from '@/lib/r2'

const calls:{url:string;init:RequestInit}[]=[]
beforeEach(()=>{
  vi.stubEnv('R2_ACCOUNT_ID','0123456789abcdef0123456789abcdef')
  vi.stubEnv('R2_ENDPOINT','https://0123456789abcdef0123456789abcdef.r2.cloudflarestorage.com')
  vi.stubEnv('R2_BUCKET_AUDIO','rts-audio')
  vi.stubEnv('R2_ACCESS_KEY_ID','AKIAEXAMPLE123456789')
  vi.stubEnv('R2_SECRET_ACCESS_KEY','do-not-print-this-secret-value')
  calls.length=0
  vi.stubGlobal('fetch',async(url:string,init:RequestInit)=>{calls.push({url,init});return new Response(null,{status:200})})
})
afterEach(()=>{vi.unstubAllEnvs();vi.unstubAllGlobals()})

describe('copyObject',()=>{
  it('sends and signs If-Match on the checked ETag and the sniffed Content-Type',async()=>{
    await copyObject('uploads/x.mp3','audio/x.mp3',{etag:'"abc123"',contentType:'audio/mpeg'})
    expect(calls).toHaveLength(1)
    const h=calls[0].init.headers as Record<string,string>
    expect(calls[0].init.method).toBe('PUT')
    expect(calls[0].url).toBe('https://0123456789abcdef0123456789abcdef.r2.cloudflarestorage.com/rts-audio/audio/x.mp3')
    expect(h['x-amz-copy-source']).toBe('/rts-audio/uploads/x.mp3')
    expect(h['x-amz-copy-source-if-match']).toBe('"abc123"')
    expect(h['x-amz-metadata-directive']).toBe('REPLACE')
    expect(h['content-type']).toBe('audio/mpeg')
    expect(h.authorization).toMatch(/SignedHeaders=content-type;host;x-amz-content-sha256;x-amz-copy-source;x-amz-copy-source-if-match;x-amz-date;x-amz-metadata-directive,/)
    expect(calls[0].init.redirect).toBe('manual')
  })
  it('refuses to copy without the ETag of the checked bytes',async()=>{
    await expect(copyObject('uploads/x.mp3','audio/x.mp3',{etag:'',contentType:'audio/mpeg'})).rejects.toThrow(/ETag/)
    expect(calls).toHaveLength(0)
  })
  it('a swapped object (412 from R2) is an error, not a copy',async()=>{
    vi.stubGlobal('fetch',async()=>new Response(null,{status:412}))
    await expect(copyObject('uploads/x.mp3','audio/x.mp3',{etag:'"abc123"',contentType:'audio/mpeg'})).rejects.toThrow('R2 COPY 412')
  })
})
