import 'server-only'
import {createTransport} from 'nodemailer'
import {z} from 'zod'
import {env,EnvError} from '../env'

// D48 — the one way the app sends email: Hostinger Mail over SMTP (smtp.hostinger.com, 465, implicit TLS).
// Supabase Auth emails (sign-up, magic link, recovery) don't come through here: they use the custom SMTP set in the
// Supabase dashboard (PLAN.md Sprint 5.3 part B). Node.js runtime only: anything importing this must not run on Edge.
//
// One recipient per call. The log keeps the message id on success and a short error code on failure: never the
// credentials, the recipient, the subject or the body.

export type EmailMessage={to:string;subject:string;text:string;html?:string}
export type EmailError=
  |'not-configured'  // SMTP_HOST, SMTP_USER, SMTP_PASS or EMAIL_FROM not set
  |'invalid-config'  // one is set but malformed (lib/env.ts), or port 465 without TLS
  |'invalid-message' // bad recipient, a line break in the subject, or no text
  |'auth'            // the server refused the login
  |'connection'      // DNS, TCP, TLS or protocol failure
  |'timeout'
  |'rejected'        // the server refused the sender, recipient or message (e.g. the mailbox's daily limit)
  |'unknown'
export type EmailResult={ok:true;messageId:string}|{ok:false;error:EmailError}
export type SmtpConfig={host:string;port:number;secure:boolean;user:string;pass:string;from:string}

/** The display name on every app email (unchanged from the previous transport). */
const SENDER_NAME='Reset to Sovereignty'
const DEFAULT_PORT=465
/** Milliseconds. A dead server never holds a request (or an `after` task) for long. */
const TIMEOUTS={connectionTimeout:10_000,greetingTimeout:10_000,socketTimeout:15_000} as const

/** The SMTP settings from the env contract, or why there are none. Never returns or logs a value on failure. */
export function smtpConfig():SmtpConfig|'not-configured'|'invalid-config'{
  try{
    const host=env('SMTP_HOST'),user=env('SMTP_USER'),pass=env('SMTP_PASS'),from=env('EMAIL_FROM')
    const port=Number(env('SMTP_PORT')??DEFAULT_PORT),secureFlag=env('SMTP_SECURE')
    if(!host||!user||!pass||!from)return 'not-configured'
    const secure=secureFlag===undefined?port===465:secureFlag==='true'
    // 465 is implicit TLS: a plain connection there would hang until the timeout.
    if(port===465&&!secure)return 'invalid-config'
    return {host,port,secure,user,pass,from}
  }catch(e){
    if(e instanceof EnvError)return e.problems.every(p=>p.problem==='missing')?'not-configured':'invalid-config'
    throw e
  }
}

const CODES:Readonly<Record<string,EmailError>>={
  EAUTH:'auth',ENOAUTH:'auth',
  ECONNECTION:'connection',ESOCKET:'connection',EDNS:'connection',ETLS:'connection',EREQUIRETLS:'connection',
  EPROTOCOL:'connection',EPROXY:'connection',ECONNREFUSED:'connection',ECONNRESET:'connection',ENOTFOUND:'connection',EAI_AGAIN:'connection',
  ETIMEDOUT:'timeout',
  EENVELOPE:'rejected',EMESSAGE:'rejected',EMAXLIMIT:'rejected',EMAXRECIPIENTS:'rejected',
}
/** Maps a thrown transport error to an EmailError. Reads only `code` and `responseCode`, never the message. */
export function emailErrorOf(e:unknown):EmailError{
  if(!e||typeof e!=='object')return 'unknown'
  const {code,responseCode}=e as {code?:unknown;responseCode?:unknown}
  if(typeof code==='string'&&Object.hasOwn(CODES,code))return CODES[code]
  if(typeof responseCode==='number'&&responseCode>=400&&responseCode<600)return 'rejected'
  return 'unknown'
}

/** What may be logged of a transport error: its code (e.g. EAUTH) and SMTP reply number, nothing else. */
function codeOf(e:unknown):string{
  if(!e||typeof e!=='object')return ''
  const {code,responseCode}=e as {code?:unknown;responseCode?:unknown}
  return [typeof code==='string'&&/^E[A-Z_]{2,20}$/.test(code)?code:'',typeof responseCode==='number'&&responseCode>=200&&responseCode<600?String(responseCode):''].filter(Boolean).join(' ')
}

const recipient=z.email().max(254)
function validMessage(m:EmailMessage):boolean{
  return recipient.safeParse(m.to).success&&!!m.subject&&m.subject.length<=500&&!/[\r\n]/.test(m.subject)&&!!m.text
}

function fail(error:EmailError,e?:unknown):EmailResult{
  // Not configured is the expected state before the mailbox exists; the caller says so in its own words.
  if(error!=='not-configured'){const code=codeOf(e);console.error(`[rts email] failed: ${error}${code?` (${code})`:''}`)}
  return {ok:false,error}
}

/** Sends one email to one recipient. Never throws. */
export async function sendEmail(m:EmailMessage):Promise<EmailResult>{
  try{
    if(!validMessage(m))return fail('invalid-message')
    const c=smtpConfig()
    if(typeof c==='string')return fail(c)
    const transport=createTransport({
      host:c.host,port:c.port,secure:c.secure,
      // Off 465, STARTTLS is required: the password and message never cross a plain connection.
      requireTLS:!c.secure,
      tls:{minVersion:'TLSv1.2',servername:c.host},
      auth:{user:c.user,pass:c.pass},
      ...TIMEOUTS,
      logger:false,debug:false,
    })
    const info=await transport.sendMail({
      from:{name:SENDER_NAME,address:c.from},
      to:m.to,subject:m.subject,text:m.text,
      ...(m.html?{html:m.html}:{}),
    })
    console.info(`[rts email] sent ${info.messageId}`)
    return {ok:true,messageId:info.messageId}
  }catch(e){
    return fail(emailErrorOf(e),e)
  }
}
