import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest'
// D48 — lib/email: Hostinger Mail over SMTP. The transport is mocked: no network. Every value is made up.
const fake=vi.hoisted(()=>({sendMail:vi.fn(),createTransport:vi.fn()}))
vi.mock('nodemailer',()=>({createTransport:fake.createTransport}))
import {checkEnv,type EnvName} from '@/lib/env'
import {sendEmail,smtpConfig,emailErrorOf} from '@/lib/email'

const SMTP={SMTP_HOST:'smtp.example.org',SMTP_USER:'alerts@example.org',SMTP_PASS:'made-up-password-1234',EMAIL_FROM:'alerts@example.org'}
const smtp=(over:Record<string,string>={})=>{for(const [k,v] of Object.entries({SMTP_PORT:'',SMTP_SECURE:'',...SMTP,...over}))vi.stubEnv(k,v)}
const MESSAGE={to:'sam@example.org',subject:'A made-up subject',text:'Made-up body text.'}
const logged=(spy:{mock:{calls:unknown[][]}})=>JSON.stringify(spy.mock.calls)

let info:ReturnType<typeof vi.spyOn>,error:ReturnType<typeof vi.spyOn>
beforeEach(()=>{
  fake.sendMail.mockReset().mockResolvedValue({messageId:'<made-up-id@example.org>'})
  fake.createTransport.mockReset().mockReturnValue({sendMail:fake.sendMail})
  info=vi.spyOn(console,'info').mockImplementation(()=>{});error=vi.spyOn(console,'error').mockImplementation(()=>{})
})
afterEach(()=>{vi.unstubAllEnvs();vi.restoreAllMocks()})

describe('SMTP variables in the env contract',()=>{
  const local={mocks:true,target:'local'} as const
  const names=(env:Record<string,string>)=>checkEnv({DEPLOY_TARGET:'local',...env},local).map(p=>`${p.name} ${p.problem}`)
  it('accepts Hostinger settings',()=>{
    expect(names({...SMTP,SMTP_HOST:'smtp.hostinger.com',SMTP_PORT:'465',SMTP_SECURE:'true',SMTP_PASS:'pass with spaces & symbols!'})).toEqual([])
  })
  it.each([
    ['SMTP_HOST','https://smtp.hostinger.com'],
    ['SMTP_HOST','smtp.hostinger.com:465'],
    ['SMTP_HOST','localhost'],
    ['SMTP_PORT','0'],
    ['SMTP_PORT','70000'],
    ['SMTP_PORT','465a'],
    ['SMTP_SECURE','yes'],
    ['SMTP_USER','alerts'],
    ['SMTP_PASS','two\nlines'],
    ['EMAIL_FROM','Reset to Sovereignty'],
  ] as [EnvName,string][])('a malformed %s (%j) is reported',(name,value)=>{
    expect(names({[name]:value})).toContain(`${name} invalid`)
  })
  it('host, user, password and sender become required at 5.12 with mocks off; port and TLS flag stay optional',()=>{
    const required=(sprint:'5.8'|'5.12')=>checkEnv({DEPLOY_TARGET:'production'},{mocks:false,target:'production',sprint}).map(p=>p.name).filter(n=>/^(SMTP_|EMAIL_)/.test(n)).sort()
    expect(required('5.8')).toEqual([])
    expect(required('5.12')).toEqual(['EMAIL_FROM','SMTP_HOST','SMTP_PASS','SMTP_USER'])
  })
  it('the password is a server secret and never shows in a problem',()=>{
    const out=JSON.stringify(checkEnv({SMTP_PASS:'DO-NOT-PRINT\nME'},local))
    expect(out).toContain('SMTP_PASS')
    expect(out).not.toContain('DO-NOT-PRINT')
  })
})

describe('smtpConfig',()=>{
  it('defaults to port 465 with implicit TLS',()=>{
    smtp()
    expect(smtpConfig()).toEqual({host:'smtp.example.org',port:465,secure:true,user:'alerts@example.org',pass:'made-up-password-1234',from:'alerts@example.org'})
  })
  it('587 defaults to STARTTLS; SMTP_SECURE overrides',()=>{
    smtp({SMTP_PORT:'587'})
    expect(smtpConfig()).toMatchObject({port:587,secure:false})
    smtp({SMTP_PORT:'587',SMTP_SECURE:'true'})
    expect(smtpConfig()).toMatchObject({port:587,secure:true})
  })
  it('refuses 465 without TLS',()=>{
    smtp({SMTP_SECURE:'false'})
    expect(smtpConfig()).toBe('invalid-config')
  })
  it('any of host, user, password or sender missing: not configured',()=>{
    for(const k of Object.keys(SMTP)){smtp({[k]:''});expect(smtpConfig(),k).toBe('not-configured')}
  })
  it('a malformed value: invalid config',()=>{
    smtp({SMTP_PORT:'nope'})
    expect(smtpConfig()).toBe('invalid-config')
  })
})

describe('emailErrorOf',()=>{
  it.each([
    ['EAUTH','auth'],['ENOAUTH','auth'],
    ['ECONNECTION','connection'],['ESOCKET','connection'],['EDNS','connection'],['ETLS','connection'],['ECONNREFUSED','connection'],
    ['ETIMEDOUT','timeout'],
    ['EENVELOPE','rejected'],['EMESSAGE','rejected'],
    ['ESOMETHINGNEW','unknown'],['toString','unknown'],
  ])('%s → %s',(code,expected)=>{
    expect(emailErrorOf(Object.assign(new Error('x'),{code}))).toBe(expected)
  })
  it('an SMTP reply 4xx/5xx without a known code is a rejection; anything else is unknown',()=>{
    expect(emailErrorOf({responseCode:550})).toBe('rejected')
    expect(emailErrorOf({responseCode:451})).toBe('rejected')
    expect(emailErrorOf({responseCode:250})).toBe('unknown')
    expect(emailErrorOf(new Error('plain'))).toBe('unknown')
    expect(emailErrorOf(null)).toBe('unknown')
    expect(emailErrorOf('EAUTH')).toBe('unknown')
  })
})

describe('sendEmail',()=>{
  it('sends one message over TLS with timeouts, and logs only the message id',async()=>{
    smtp()
    expect(await sendEmail({...MESSAGE,html:'<p>Made-up</p>'})).toEqual({ok:true,messageId:'<made-up-id@example.org>'})
    expect(fake.createTransport).toHaveBeenCalledWith(expect.objectContaining({
      host:'smtp.example.org',port:465,secure:true,requireTLS:false,auth:{user:'alerts@example.org',pass:'made-up-password-1234'},
      connectionTimeout:expect.any(Number),greetingTimeout:expect.any(Number),socketTimeout:expect.any(Number),logger:false,debug:false,
    }))
    expect(fake.sendMail).toHaveBeenCalledWith({from:{name:'Reset to Sovereignty',address:'alerts@example.org'},...MESSAGE,html:'<p>Made-up</p>'})
    expect(logged(info)).toContain('<made-up-id@example.org>')
    for(const secret of ['sam@example.org','made-up-password','A made-up subject','Made-up body'])expect(logged(info),secret).not.toContain(secret)
  })
  it('off port 465, STARTTLS is required',async()=>{
    smtp({SMTP_PORT:'587'})
    await sendEmail(MESSAGE)
    expect(fake.createTransport).toHaveBeenCalledWith(expect.objectContaining({port:587,secure:false,requireTLS:true}))
  })
  it('not configured: no transport, nothing logged',async()=>{
    smtp({SMTP_PASS:''})
    expect(await sendEmail(MESSAGE)).toEqual({ok:false,error:'not-configured'})
    expect(fake.createTransport).not.toHaveBeenCalled()
    expect(error).not.toHaveBeenCalled()
  })
  it.each([
    [{...MESSAGE,to:'not an address'}],
    [{...MESSAGE,to:'a@example.org, b@example.org'}],
    [{...MESSAGE,subject:'Hi\r\nBcc: x@example.org'}],
    [{...MESSAGE,text:''}],
  ])('refuses a bad message before connecting: %j',async m=>{
    smtp()
    expect(await sendEmail(m)).toEqual({ok:false,error:'invalid-message'})
    expect(fake.createTransport).not.toHaveBeenCalled()
  })
  it('a transport failure is returned and logged as a code only, never thrown',async()=>{
    smtp()
    fake.sendMail.mockRejectedValue(Object.assign(new Error('Invalid login: 535 Authentication failed for alerts@example.org pass made-up-password-1234'),{code:'EAUTH',responseCode:535,response:'535 sam@example.org'}))
    expect(await sendEmail(MESSAGE)).toEqual({ok:false,error:'auth'})
    expect(logged(error)).toContain('auth (EAUTH 535)')
    for(const secret of ['sam@example.org','alerts@example.org','made-up-password','Authentication failed'])expect(logged(error),secret).not.toContain(secret)
    fake.createTransport.mockImplementation(()=>{throw Object.assign(new Error('boom'),{code:'ECONFIG'})})
    expect(await sendEmail(MESSAGE)).toEqual({ok:false,error:'unknown'})
  })
})
