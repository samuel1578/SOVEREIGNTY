'use client'
// Admin → My profile: staff (owner and assistant) change their own name and profile photo. The same form and photo
// path as a member's Account (components/profile-editor.tsx); staff can't open /account (D52), so it lives here.
import {useState} from 'react'
import useSWR from 'swr'
import {getSession} from '@/app/actions/auth'
import {read} from '@/lib/client'
import {Failure,SkeletonRow} from '../states'
import {ProfileEditor} from '../profile-editor'

export function MyProfile(){
  const {data,error,mutate}=useSWR(['admin-my-profile'],()=>read(getSession()))
  const [msg,setMsg]=useState('')
  if(error)return <Failure retry={()=>void mutate()} detail={error instanceof Error?error.message:undefined}/>
  if(data===undefined)return <SkeletonRow rows={3}/>
  if(!data)return <p>Please sign in again to change your profile.</p>
  return <section className="panel account-panel" aria-label="Your profile">
    <p className="fine">How you appear in admin, in the activity log and around the site.</p>
    <ProfileEditor session={data} onPhoto={()=>void mutate()} msg={msg} setMsg={setMsg}/>
  </section>
}
