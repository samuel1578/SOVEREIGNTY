import {afterEach,describe,expect,it,vi} from 'vitest'
// PLAN.md Sprint 5.8 — R2's SigV4 signing: our own presigned PUT (one key, one length, 15 minutes) and the two
// published AWS reference vectors (the S3 query-string example and the AWS4 test-suite `get-vanilla`).
import {presignPut} from '@/lib/r2'
import {presignUrl,signRequest} from '@/lib/sigv4'

const set=()=>{
  vi.stubEnv('R2_ACCOUNT_ID','0123456789abcdef0123456789abcdef')
  vi.stubEnv('R2_ENDPOINT','https://0123456789abcdef0123456789abcdef.r2.cloudflarestorage.com')
  vi.stubEnv('R2_BUCKET_AUDIO','rts-audio')
  vi.stubEnv('R2_ACCESS_KEY_ID','AKIAEXAMPLE123456789')
  vi.stubEnv('R2_SECRET_ACCESS_KEY','do-not-print-this-secret-value')
}
afterEach(()=>vi.unstubAllEnvs())

describe('presignPut',()=>{
  it('signs a PUT for one staging key, one length and nothing else',()=>{
    set()
    const key='uploads/00000000-0000-4000-d000-000000000001.mp3'
    const url=presignPut(key,1234)
    expect(url.startsWith('https://0123456789abcdef0123456789abcdef.r2.cloudflarestorage.com/rts-audio/'+key+'?')).toBe(true)
    expect(url).toContain('X-Amz-Algorithm=AWS4-HMAC-SHA256')
    expect(url).toContain('X-Amz-Expires=900')
    // The declared byte length is part of the signature, so R2 refuses a body of another size.
    expect(url).toContain('X-Amz-SignedHeaders=content-length%3Bhost')
    expect(url).toMatch(/X-Amz-Signature=[0-9a-f]{64}$/)
    // The secret never travels in the URL; the credential names the key id and the date scope, as SigV4 requires.
    expect(url).not.toContain('do-not-print-this-secret-value')
    expect(url).toContain('X-Amz-Credential=AKIAEXAMPLE123456789%2F')
  })
  it('binds the signature to the declared size',()=>{
    set()
    expect(presignPut('uploads/00000000-0000-4000-d000-000000000001.mp3',1000))
      .not.toBe(presignPut('uploads/00000000-0000-4000-d000-000000000001.mp3',1001))
  })
  it('writes the query in SigV4 order',()=>{
    set()
    const url=presignPut('uploads/00000000-0000-4000-d000-000000000002.m4a',10)
    const names=['X-Amz-Algorithm','X-Amz-Credential','X-Amz-Date','X-Amz-Expires','X-Amz-SignedHeaders','X-Amz-Signature']
    const positions=names.map(n=>url.indexOf(n+'='))
    expect(positions.every(p=>p>=0)).toBe(true)
    expect([...positions].sort((a,b)=>a-b)).toEqual(positions)
  })
  it('names a missing variable, never a value',()=>{
    set()
    vi.stubEnv('R2_SECRET_ACCESS_KEY','')
    expect(()=>presignPut('uploads/x.mp3',1)).toThrow(/R2_SECRET_ACCESS_KEY missing/)
    try{presignPut('uploads/x.mp3',1)}catch(e){expect(String(e)).not.toContain('do-not-print')}
  })
})

describe('published AWS SigV4 vectors',()=>{
  it('reproduces the presigned GET URL from the S3 query-string example',()=>{
    const url=presignUrl({
      method:'GET',
      origin:'https://examplebucket.s3.amazonaws.com',
      host:'examplebucket.s3.amazonaws.com',
      path:'/test.txt',
      region:'us-east-1',
      service:'s3',
      accessKey:'AKIAIOSFODNN7EXAMPLE',
      secretKey:'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
      date:new Date('2013-05-24T00:00:00Z'),
      expiresSeconds:86400,
    })
    expect(url).toBe('https://examplebucket.s3.amazonaws.com/test.txt?X-Amz-Algorithm=AWS4-HMAC-SHA256'
      +'&X-Amz-Credential=AKIAIOSFODNN7EXAMPLE%2F20130524%2Fus-east-1%2Fs3%2Faws4_request'
      +'&X-Amz-Date=20130524T000000Z&X-Amz-Expires=86400&X-Amz-SignedHeaders=host'
      +'&X-Amz-Signature=aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404')
  })
  it('reproduces the AWS4 test suite get-vanilla Authorization line',()=>{
    const r=signRequest({
      method:'GET',
      path:'/',
      headers:{host:'example.amazonaws.com','x-amz-date':'20150830T123600Z'},
      region:'us-east-1',
      service:'service',
      accessKey:'AKIDEXAMPLE',
      secretKey:'wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY',
      date:new Date('2015-08-30T12:36:00Z'),
      payloadHash:'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    })
    expect(r.authorization).toBe('AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE/20150830/us-east-1/service/aws4_request, '
      +'SignedHeaders=host;x-amz-date, Signature=5fa00fa31553b73ebf1942676e86291e8372ff2a2260956d9b8aae1d763fbf31')
  })
})
