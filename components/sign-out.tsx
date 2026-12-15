'use client'
import {useState,type ReactNode} from 'react'
import {mutate} from 'swr'

// Every Sign out button on the site is this form (app/auth/signout/route.ts does the work). Without JS it is a plain
// POST that the server answers with a 303 to /. With JS the same POST goes through fetch, so it can show
// "Signing out…" and an error. The follow-up (clear SWR, tell the header, full page load of /) runs outside React,
// so it still happens if a menu closes and unmounts the button meanwhile.
export const SIGN_OUT_PATH='/auth/signout'
export const SIGN_OUT_FAILED='Couldn\'t sign you out. Check your connection and try again.'

/** True once the server has answered with its redirect (the auth cookies are cleared by then). */
export async function postSignOut():Promise<boolean>{
  try{
    const r=await fetch(SIGN_OUT_PATH,{method:'POST',credentials:'same-origin',redirect:'manual',cache:'no-store'})
    return r.type==='opaqueredirect'||r.ok||r.status===303
  }catch{return false}
}
/** After sign-out: nothing signed-in may stay on screen or in memory. A full load of / also empties the router cache. */
export async function afterSignOut(done?:()=>void){
  await mutate(()=>true,undefined,{revalidate:false})
  window.dispatchEvent(new Event('rts-role'))
  done?.()
  // A full load on purpose: router.push would keep the router cache and any signed-in client state.
  window.location.assign('/') // eslint-disable-line @next/next/no-location-assign-relative-destination
}

let inflight:Promise<boolean>|null=null
/** Starts the sign-out once (a second tap joins the first). Lives outside React, so unmounting can't cancel it. */
export function runSignOut(done?:()=>void):Promise<boolean>{
  inflight??=postSignOut().then(async ok=>{if(ok)await afterSignOut(done);else inflight=null;return ok})
  return inflight
}
/** Tests only: forget a finished sign-out. */
export const resetSignOut=()=>{inflight=null}

export function SignOutForm({className,icon,label='Sign out',onSignedOut}:{className?:string;icon?:ReactNode;label?:string;onSignedOut?:()=>void}){
  const [state,setState]=useState<'idle'|'pending'|'error'>('idle')
  const start=()=>{
    if(state==='pending')return
    setState('pending')
    void runSignOut(onSignedOut).then(ok=>{if(!ok)setState('error')})
  }
  // The work starts in the button's own click (touch, mouse, Enter and Space all end in a click), before the click
  // reaches any menu that might close on it. onSubmit covers any other way the form is submitted.
  return <form method="post" action={SIGN_OUT_PATH} className="signout-form" onSubmit={e=>{e.preventDefault();start()}}>
    <button type="submit" className={className} disabled={state==='pending'} aria-busy={state==='pending'||undefined} onClick={e=>{e.preventDefault();start()}}>{icon}{state==='pending'?'Signing out…':state==='error'?'Try again':label}</button>
    {state==='error'&&<p className="signout-error" role="alert">{SIGN_OUT_FAILED}</p>}
  </form>
}
