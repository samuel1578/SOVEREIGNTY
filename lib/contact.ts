// D14 — contact form rules, shared by the browser form and the server action (which re-checks).
// TODO(backend): move to the zod schemas in lib/schemas/ (roadmap S0.P3); keep these messages.
import {copy} from './copy'
// The database checks the topic text word for word (0002), so these keys aren't editable (lib/copy.ts).
export const TOPICS=(['contact.topic.1','contact.topic.2','contact.topic.3','contact.topic.4'] as const).map(k=>copy(k))
export const MESSAGE_MIN=10,MESSAGE_MAX=5000
export type ContactInput={name:string;email:string;topic:string;message:string;/** Spam trap: humans never see or fill it. */website?:string}
export type ContactField='name'|'email'|'topic'|'message'
// Deliberately strict so the address is also safe inside a `mailto:` link in the admin inbox.
const EMAIL=/^[A-Za-z0-9._%+'-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/
export function validateContact(i:Partial<ContactInput>):Partial<Record<ContactField,string>>{
  const e:Partial<Record<ContactField,string>>={}
  const name=(i.name||'').trim(),email=(i.email||'').trim(),message=(i.message||'').trim()
  if(!name||name.length>120)e.name=copy('contact.error.name')
  if(!EMAIL.test(email)||email.length>254)e.email=copy('contact.error.email')
  if(!TOPICS.includes(i.topic||''))e.topic=copy('contact.error.topic')
  if(message.length<MESSAGE_MIN)e.message=copy('contact.error.message');else if(message.length>MESSAGE_MAX)e.message=copy('contact.error.tooLong')
  return e
}
