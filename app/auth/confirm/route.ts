import type {NextRequest} from 'next/server'
import type {EmailOtpType} from '@supabase/supabase-js'
import {nextFromEmailLink as nextFrom} from '@/lib/redirect'
import {mocksOn} from '@/lib/runtime-target'
import {userClient} from '@/lib/supabase/server'
import {logError} from '@/lib/log'
import {noteStaffSignIn} from '@/lib/services/staff-signin'
// D48 — the new-device alert sends SMTP email (lib/email, nodemailer). Route handlers run on Node.js by default; with
// cacheComponents on, a `runtime` segment export is not allowed, so none is set here. Never move this route to Edge.
// D12 — where every email link lands (sign-up confirmation, magic link, invite, email change). Sprint 5.3: with mocks
// off, verifyOtp({token_hash, type}) sets the session cookies on this response; the link works in any browser (no
// PKCE verifier needed). The templates (supabase/templates/) pass `redirect_to` = the emailRedirectTo the app chose;
// only its same-origin `next` is used. Any failure: /sign-in?expired=1. Locations are relative.
const TYPES:readonly EmailOtpType[]=['email','signup','magiclink','invite','email_change']
const go=(path:string)=>new Response(null,{status:307,headers:{Location:path,'Cache-Control':'no-store'}})
export async function GET(request:NextRequest){
  const q=request.nextUrl.searchParams,next=nextFrom(q)
  if(mocksOn())return go(next)
  const tokenHash=q.get('token_hash'),type=q.get('type') as EmailOtpType|null
  if(!tokenHash||tokenHash.length>512||!type||!TYPES.includes(type))return go('/sign-in?expired=1')
  try{
    const supabase=await userClient()
    const {data,error}=await supabase.auth.verifyOtp({type,token_hash:tokenHash})
    if(error)throw error
    // Sprint 5.4 (D40): staff devices and new-device alerts. Never throws; never blocks the redirect.
    await noteStaffSignIn(supabase,data.user,request.headers)
  }catch(e){logError('auth.confirm',e);return go('/sign-in?expired=1')}
  return go(next)
}
