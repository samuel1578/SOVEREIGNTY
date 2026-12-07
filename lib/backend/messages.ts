import 'server-only'
import {userClient} from '../supabase/server'
import {serviceClient} from '../supabase/service'
import {UserError} from '../services/errors'
import {check,list,MISSING} from './errors'
import type {Cols} from './rows'
import type {ContactMessage,MessageStatus} from '../types'

// PLAN.md Sprint 5.5a (D14, D37) — contact messages with mocks off. Staff read them and change their status only (column
// grant in 0004; read_by / read_at are stamped by the database, 0008). Sending is the one write here that uses the
// service role (D14): visitors have no Data API insert, and lib/services/contact.ts rate-limits before it gets here.

type MessageRow=Cols<'contact_messages','id'|'name'|'email'|'topic'|'message'|'status'|'created_at'>
const toMessage=(r:MessageRow):ContactMessage=>({id:r.id,name:r.name,email:r.email,topic:r.topic,message:r.message,status:r.status,createdAt:r.created_at})

/** Newest first. */
export async function loadMessages(limit=500):Promise<ContactMessage[]>{
  const c=await userClient()
  return list<MessageRow>(await c.from('contact_messages').select('id,name,email,topic,message,status,created_at').order('created_at',{ascending:false}).limit(limit)).map(toMessage)
}

export async function countNewMessages():Promise<number>{
  const c=await userClient()
  const r=await c.from('contact_messages').select('id',{count:'exact',head:true}).eq('status','new')
  check(r)
  return r.count??0
}

export async function setMessageStatus(id:string,status:MessageStatus){
  const c=await userClient()
  const rows=check(await c.from('contact_messages').update({status}).eq('id',id).select('id'))
  if(!rows?.length)throw new UserError(MISSING)
}

/** D14 — the only insert path for contact messages. The caller has validated the fields and applied the rate limits. */
export async function insertMessage(m:{name:string;email:string;topic:string;message:string}){
  check(await serviceClient().from('contact_messages').insert(m))
}
