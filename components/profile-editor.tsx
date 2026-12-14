'use client'
// The profile form: name and profile photo. Members use it on Account; staff on Admin → My profile. The photo takes the
// same path for both (D43, D53): mocks off a new photo goes to R2 through the image upload path (/img/a/…, the same
// limits and the trg_20_avatar guard); removing one clears the profile's address and revokes the old photo.
import {useState} from 'react'
import {mutate as refresh} from 'swr'
import {USE_MOCKS} from '@/lib/config'
import {updateProfile} from '@/app/actions/member'
import {updateAvatar} from '@/app/actions/onboarding'
import {uploadAvatar} from '@/lib/avatar-upload'
import {PhotoPicker} from './profile'

export type ProfileSession={name:string;email:string;avatarUrl?:string|null}

/** `msg`/`setMsg`: the status line under the form, owned by the page (Account also reports a failed delete in it). */
export function ProfileEditor({session:s,onPhoto,msg,setMsg,formKey}:{session:ProfileSession;onPhoto:()=>void;msg:string;setMsg:(m:string)=>void;formKey?:string}){
  const [photoBusy,setPhotoBusy]=useState(false)
  const savePhoto=async(v:string|null)=>{setPhotoBusy(true);const r=v&&!USE_MOCKS?await uploadAvatar(v):await updateAvatar(v);setPhotoBusy(false);setMsg(r.ok?(v?'Photo saved.':'Photo removed.'):r.error);if(r.ok)onPhoto()}
  return <>
    <div id="photo"><PhotoPicker value={s.avatarUrl} name={s.name} busy={photoBusy} onChange={savePhoto}/></div>
    <form key={formKey} className="form-stack account-form" onSubmit={async e=>{e.preventDefault();const r=await updateProfile(String(new FormData(e.currentTarget).get('name')));setMsg(r.ok?'Saved.':r.error);if(r.ok)void refresh(()=>true)}}>
      <label>Name<input name="name" defaultValue={s.name} required/></label>
      <label>Email<input readOnly value={s.email}/><small className="fine">Your sign-in email can&apos;t be changed here.</small></label>
      <button className="pill">Save changes</button><span role="status">{msg}</span>
    </form>
  </>
}
