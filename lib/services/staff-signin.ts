import 'server-only'
import {after} from 'next/server'
import type {SupabaseClient,User} from '@supabase/supabase-js'
import {deviceFingerprint} from '../staff-device'
import {clientAddress} from './request'
import {sendAlert,newDeviceAlert} from './alerts'
import {logError} from '../log'

// PLAN.md Sprint 5.4, D40 — runs in /auth/confirm and /auth/callback right after a session is created. For staff it
// records the device (public.note_staff_device, migration 0007) and, on a device not seen before, queues an alert
// email to the person who signed in; an assistant's alert also goes to every owner (D41), whose addresses the assistant's
// own client may read (staff read profiles, 0004). Members are answered 'not-staff' by the database and nothing else happens.
// Never blocks sign-in: every failure is logged without personal data and the redirect goes ahead.

export type DeviceNote='new'|'known'|'not-staff'|'skipped'|'failed'

/** Runs `fn` after the response is sent; outside a request (tests, scripts) it just starts it. */
function queue(fn:()=>Promise<unknown>){
  try{after(fn)}catch{void fn().catch(e=>logError('alert.queue',e))}
}

/** D41 — the owners' addresses when the person signing in isn't an owner; none for an owner. A failed read sends the
 *  alert to the person alone rather than not at all. */
async function ownersToCopy(supabase:SupabaseClient,userId:string):Promise<string[]>{
  try{
    const {data,error}=await supabase.from('profiles').select('id,email').eq('role','owner').overrideTypes<{id:string;email:string|null}[],{merge:false}>()
    if(error)throw error
    const owners=data??[]
    return owners.some(o=>o.id===userId)?[]:owners.flatMap(o=>o.email?[o.email]:[])
  }catch(e){logError('auth.device.owners',e);return []}
}

export async function noteStaffSignIn(supabase:SupabaseClient,user:Pick<User,'id'|'email'>|null|undefined,h:Headers):Promise<DeviceNote>{
  try{
    if(!user)return 'skipped'
    const fingerprint=deviceFingerprint(h.get('user-agent'),clientAddress(h))
    if(!fingerprint)return 'skipped'
    const {data,error}=await supabase.rpc('note_staff_device',{fingerprint})
    if(error)throw error
    const note=data==='new'||data==='known'||data==='not-staff'?data:'failed'
    if(note==='new'&&user.email){const to=user.email,cc=await ownersToCopy(supabase,user.id);queue(()=>sendAlert(newDeviceAlert(to,cc)))}
    return note
  }catch(e){
    logError('auth.device',e)
    return 'failed'
  }
}
