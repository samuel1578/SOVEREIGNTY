import 'server-only'
import {sendEmail} from '../email'
import {logError} from '../log'

// PLAN.md Sprint 5.4, D40 — alert emails (new-device sign-in now; disputes and transcripts later, 5.9b/5.12).
// The transport is Hostinger Mail SMTP through lib/email (D48). Until SMTP_HOST, SMTP_USER, SMTP_PASS and EMAIL_FROM
// are set (PLAN.md Sprint 5.3 part B, 👤) the alert is logged as "pending transport" with its kind only, never the
// address or any detail. An alert never throws: whatever happens, the caller carries on (sign-in is never blocked on it).

export type AlertKind='staff-new-device'
/** `cc`: other people who must see it (D41: every owner, on an assistant's new-device alert). Each gets their own copy:
 *  lib/email sends to one recipient per call. */
export type Alert={kind:AlertKind;to:string;cc?:string[];subject:string;text:string}
export type AlertOutcome='sent'|'pending-transport'|'failed'

/** `to` first, then each copy, without duplicates (case ignored) or blanks. */
const recipientsOf=(a:Alert)=>{
  const seen=new Set<string>()
  return [a.to,...(a.cc??[])].filter(e=>{const k=e?.trim().toLowerCase();if(!k||seen.has(k))return false;seen.add(k);return true})
}

export async function sendAlert(a:Alert):Promise<AlertOutcome>{
  try{
    let outcome:AlertOutcome='sent'
    for(const to of recipientsOf(a)){
      const r=await sendEmail({to,subject:a.subject,text:a.text})
      if(r.ok)continue
      if(r.error==='not-configured'){
        console.info(`[rts alert] ${a.kind}: pending transport (SMTP_HOST, SMTP_USER, SMTP_PASS or EMAIL_FROM not set)`)
        return 'pending-transport'
      }
      outcome='failed'
    }
    return outcome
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
