import 'server-only'
import {UserError} from './errors'
import {store,result,guard,clientIp} from './store'
import {valid} from './fields'
import {adminArgs} from '../schemas/admin'
import {publicArgs} from '../schemas/public'
import {validateContact,type ContactInput} from '../contact'
import {limitCaller} from '../rate-limit'
import {mocksOn} from '../runtime-target'
import {insertMessage,setMessageStatus as liveSetStatus} from '../backend/messages'
import type {MessageStatus,Result} from '../types'

// D14 — public contact form (P15). Anyone may send; only staff can read (A12).
// Sprint 5.5a — mocks off, the message is inserted with the service role (D14: visitors have no Data API insert) after
// the checks and rate limits below. TODO(backend): email the owner the "New message" alert (content §10, 5.12).
// Sprint 5.1 — shape first (F-16), then the form's own messages, then 5 an hour per address and per email (F-14;
// lib/rate-limit.ts).
export function sendContactMessage(input:ContactInput):Promise<Result<null>>{
  return result(async()=>{
    const [i]=valid(publicArgs.sendContactMessage,[input])
    const fieldErrors=validateContact(i)
    const first=Object.values(fieldErrors)[0]
    if(first)throw new UserError(first,fieldErrors as Record<string,string>)
    await limitCaller('contact',i.email,clientIp())
    // Spam trap filled in: report success so bots learn nothing, but store nothing.
    if(i.website)return null
    if(!mocksOn()){await insertMessage({name:i.name.trim(),email:i.email.trim(),topic:i.topic,message:i.message.trim()});return null}
    store.messages.unshift({id:crypto.randomUUID(),name:i.name.trim(),email:i.email.trim(),topic:i.topic,message:i.message.trim(),status:'new',createdAt:new Date().toISOString()})
    return null
  },{live:true})
}

// Staff change the status only (mocks off: under RLS; the database stamps who read it, 0008).
export const setMessageStatus=(id:string,status:MessageStatus)=>result(async()=>{
  guard();const [messageId,next]=valid(adminArgs.setMessageStatus,[id,status])
  if(!mocksOn())return liveSetStatus(messageId,next)
  const m=store.messages.find(x=>x.id===messageId)
  if(!m)throw new UserError('Nothing here yet.')
  m.status=next
},{live:true})
