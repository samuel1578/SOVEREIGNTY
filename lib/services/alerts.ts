import 'server-only'
import {env} from '../env'
import {logError} from '../log'

// PLAN.md Sprint 5.4, D40 — alert emails (new-device sign-in now; disputes and transcripts later, 5.9b/5.12).
// The transport is Brevo's transactional email API. Until the owner has a Brevo account (PLAN.md Sprint 5.3 part B, 👤)
// ALERT_EMAIL_API_KEY or ALERT_EMAIL_FROM (the verified Brevo sender, D41) is unset: the alert is logged as "pending
// transport" with its kind only, never the address or any detail. An alert never throws: whatever happens, the caller
// carries on (sign-in is never blocked on it).

export type AlertKind='staff-new-device'
/** `cc`: other people who must see it (D41: every owner, on an assistant's new-device alert). */
export type Alert={kind:AlertKind;to:string;cc?:string[];subject:string;text:string}
export type AlertOutcome='sent'|'pending-transport'|'failed'

const BREVO='https://api.brevo.com/v3/smtp/email'

export async function sendAlert(a:Alert):Promise<AlertOutcome>{
  try{
    const key=env('ALERT_EMAIL_API_KEY'),from=env('ALERT_EMAIL_FROM')
    if(!key||!from){
      console.info(`[rts alert] ${a.kind}: pending transport (ALERT_EMAIL_API_KEY or ALERT_EMAIL_FROM not set)`)
      return 'pending-transport'
    }
    const cc=[...new Set(a.cc??[])].filter(e=>e&&e.toLowerCase()!==a.to.toLowerCase()).map(email=>({email}))
    const r=await fetch(BREVO,{
      method:'POST',
      headers:{'api-key':key,'content-type':'application/json',accept:'application/json'},
      body:JSON.stringify({sender:{name:'Reset to Sovereignty',email:from},to:[{email:a.to}],...(cc.length?{cc}:{}),subject:a.subject,textContent:a.text}),
      signal:AbortSignal.timeout(5000),
    })
    if(!r.ok)throw Object.assign(new Error('alert transport refused'),{code:r.status})
    return 'sent'
  }catch(e){
    logError('alert.'+a.kind,e)
    return 'failed'
  }
}

/** The new-device email, in plain words. No address, place or device detail: those would be personal data in a mailbox. */
export const newDeviceAlert=(to:string,cc:string[]=[]):Alert=>({
  kind:'staff-new-device',to,cc,
  subject:'New sign-in to the Reset to Sovereignty admin',
  text:[
    'Hello,',
    'Your admin account was just signed in to from a browser or network we haven’t seen for you before.',
    cc.length?'This email is also sent to the owner, because the account is an assistant’s.':'',
    'If this was you, there’s nothing to do.',
    'If it wasn’t, tell the owner straight away and secure your email or Google account: anyone who can read your email can sign in.',
    '— Reset to Sovereignty',
  ].join('\n\n'),
})
