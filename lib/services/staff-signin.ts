import 'server-only'
import {after} from 'next/server'
import type {SupabaseClient,User} from '@supabase/supabase-js'
import {deviceFingerprint} from '../staff-device'
import {clientAddress} from './request'
import {sendAlert,newDeviceAlert} from './alerts'
import {logError} from '../log'

// PLAN.md Sprint 5.4, D40 — runs in /auth/confirm and /auth/callback right after a session is created. For staff it
// records the device (public.note_staff_device, migration 0007) and, on a device not seen before, queues an alert
// email to the person who signed in. Members are answered 'not-staff' by the database and nothing else happens.
// Never blocks sign-in: every failure is logged without personal data and the redirect goes ahead.

export type DeviceNote='new'|'known'|'not-staff'|'skipped'|'failed'

/** Runs `fn` after the response is sent; outside a request (tests, scripts) it just starts it. */
function queue(fn:()=>Promise<unknown>){
  try{after(fn)}catch{void fn().catch(e=>logError('alert.queue',e))}
}

export async function noteStaffSignIn(supabase:SupabaseClient,user:Pick<User,'id'|'email'>|null|undefined,h:Headers):Promise<DeviceNote>{
  try{
    if(!user)return 'skipped'
    const fingerprint=deviceFingerprint(h.get('user-agent'),clientAddress(h))
    if(!fingerprint)return 'skipped'
    const {data,error}=await supabase.rpc('note_staff_device',{fingerprint})
    if(error)throw error
    const note=data==='new'||data==='known'||data==='not-staff'?data:'failed'
    if(note==='new'&&user.email){const to=user.email;queue(()=>sendAlert(newDeviceAlert(to)))}
    return note
  }catch(e){
    logError('auth.device',e)
    return 'failed'
  }
}
