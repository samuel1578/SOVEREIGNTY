import type {NextRequest} from 'next/server'
import {safeNext} from '@/lib/redirect'
import {mocksOn} from '@/lib/runtime-target'
import {userClient} from '@/lib/supabase/server'
import {logError} from '@/lib/log'
import {noteStaffSignIn} from '@/lib/services/staff-signin'
// D48 — the new-device alert sends SMTP email (lib/email, nodemailer). Route handlers run on Node.js by default; with
// cacheComponents on, a `runtime` segment export is not allowed, so none is set here. Never move this route to Edge.
// D12 — OAuth (Google) and PKCE callback. Sprint 5.3: with mocks off the `code` is exchanged for a session (the
// cookies are set on this response), then the browser goes to a validated same-origin `next`.
// Any failure: /sign-in?expired=1. Locations are relative, so a forged Host header can't choose the site.
const go=(path:string)=>new Response(null,{status:307,headers:{Location:path,'Cache-Control':'no-store'}})
export async function GET(request:NextRequest){
  const q=request.nextUrl.searchParams,next=safeNext(q.get('next'))
  if(mocksOn())return go(next)
  const code=q.get('code')
  if(!code||code.length>512)return go('/sign-in?expired=1')
  try{
    const supabase=await userClient()
    const {data,error}=await supabase.auth.exchangeCodeForSession(code)
    if(error)throw error
    // Sprint 5.4 (D40): staff devices and new-device alerts. Never throws; never blocks the redirect.
    await noteStaffSignIn(supabase,data.user,request.headers)
  }catch(e){logError('auth.callback',e);return go('/sign-in?expired=1')}
  return go(next)
}
