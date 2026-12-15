import type {NextRequest} from 'next/server'
import {SITE_URL} from '@/lib/config'
import {mocksOn} from '@/lib/runtime-target'
import {userClient} from '@/lib/supabase/server'
import {isAuthCookie,sameOrigin} from '@/lib/sign-out'
import {logError} from '@/lib/log'

// The one way to sign out (every button posts here: components/sign-out.tsx). POST only, so a prefetch or a link can
// never sign anyone out; same-origin only (Origin, else Referer), so another site can't either. Supabase's signOut runs
// on the server, then every auth cookie is deleted explicitly, chunked session cookies (sb-<ref>-auth-token.0, .1…)
// included, along with the UI hints and the review identity. Always a 303 to / with no-store, so the browser follows it
// with a GET and nothing caches the signed-in page.
const NO_STORE='no-store, max-age=0'

export async function POST(req:NextRequest){
  if(!sameOrigin(req))return new Response('Forbidden',{status:403,headers:{'Cache-Control':NO_STORE}})
  if(!mocksOn()){
    // A failure here still signs this browser out below; the refresh token then simply expires.
    try{const {error}=await (await userClient()).auth.signOut({scope:'local'});if(error)logError('auth.signout',error)}
    catch(e){logError('auth.signout',e)}
  }
  const headers=new Headers({Location:'/','Cache-Control':NO_STORE})
  const secure=SITE_URL.startsWith('https://')?'; Secure':''
  for(const {name} of req.cookies.getAll())if(isAuthCookie(name))headers.append('Set-Cookie',`${name}=; Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax${secure}`)
  return new Response(null,{status:303,headers})
}
const notAllowed=()=>new Response('Method Not Allowed',{status:405,headers:{Allow:'POST','Cache-Control':NO_STORE}})
export const GET=notAllowed,HEAD=notAllowed
