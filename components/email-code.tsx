'use client'
import {useEffect,useId,useState} from 'react'
import {verifyEmailCode} from '@/app/actions/auth'
import {OTP_LENGTH,RESEND_SECONDS} from '@/lib/config'
import type {Result} from '@/lib/types'
import {Button} from './ui/button'

/** Digits only, at most the project's code length: a pasted "123 456" or "123-456" becomes "123456". */
export const cleanCode=(v:string)=>v.replace(/\D/g,'').slice(0,OTP_LENGTH)

/**
 * The code from the sign-in or sign-up email, for a person whose link opens in the mail app's own browser: entering
 * it here signs in on this device. On success the page goes where the link would have gone (a full load, so the new
 * session cookies apply everywhere). Resend waits as long as Supabase does between emails to one address.
 */
export function EmailCode({email,next,resend,intro="We've emailed you a link and a code. Enter the code here to sign in on this device."}:
  {email:string;next:string;resend:()=>Promise<Result<unknown>>;intro?:string}){
  const id=useId(),[code,setCode]=useState(''),[msg,setMsg]=useState(''),[note,setNote]=useState(''),[busy,setBusy]=useState(false)
  const [until,setUntil]=useState(()=>Date.now()+RESEND_SECONDS*1000),[now,setNow]=useState(()=>Date.now())
  const left=Math.max(0,Math.ceil((until-now)/1000))
  useEffect(()=>{if(!left)return;const t=setInterval(()=>setNow(Date.now()),300);return()=>clearInterval(t)},[left])
  async function verify(){
    if(busy)return
    if(code.length!==OTP_LENGTH){setMsg(`Enter the ${OTP_LENGTH}-digit code from the email.`);return}
    setBusy(true);setMsg('');setNote('')
    try{
      const r=await verifyEmailCode(email,code,next)
      if(!r.ok){setMsg(r.error);return}
      window.location.assign(r.data.next)
    }catch{setMsg('Please check your connection and try again.')}
    finally{setBusy(false)}
  }
  async function again(){
    if(left||busy)return
    setBusy(true);setMsg('');setNote('')
    try{
      const r=await resend()
      if(!r.ok){setMsg(r.error);return}
      setUntil(Date.now()+RESEND_SECONDS*1000);setNow(Date.now());setCode('');setNote('We’ve sent a new link and code. Use the newest one.')
    }catch{setMsg('Please check your connection and try again.')}
    finally{setBusy(false)}
  }
  return <div className="email-code">
    <p>{intro}</p>
    <form noValidate onSubmit={e=>{e.preventDefault();void verify()}}>
      <label htmlFor={id}>Sign-in code</label>
      <input id={id} className="code-input" name="code" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]*"
        spellCheck={false} value={code} aria-describedby={id+'-hint'} aria-invalid={!!msg||undefined}
        onChange={e=>{setCode(cleanCode(e.target.value));setMsg('')}}/>
      <small id={id+'-hint'}>{OTP_LENGTH} digits, from the same email as the link.</small>
      <Button type="submit" disabled={busy} aria-busy={busy}>{busy?'Checking…':'Sign in with this code'}</Button>
    </form>
    <button type="button" className="outline" disabled={left>0||busy} onClick={()=>void again()}>{left?`Resend in ${left}s`:'Resend email'}</button>
    {msg&&<p role="alert">{msg}</p>}
    <p className="fine" role="status">{note}</p>
  </div>
}
