import {NextResponse,type NextRequest} from 'next/server'
import {createHash,timingSafeEqual} from 'node:crypto'
import {mocksOn,reviewOn} from './lib/runtime-target'
import {refreshSession,syncHint,syncStaffHint,redirectWith} from './lib/supabase/proxy'
import {adminGate,adminGateTarget} from './lib/staff-session'
import {parseIdentity,isMemberIdentity} from './lib/identity'

// D29 / F-13 — a preview deploy is password-protected on every path, including static assets, API routes,
// Server Actions and the mock image route. With a missing or empty credential it fails closed with 503.
// Credentials are server-only, compared in constant time, and never logged.
const same=(a:string,b:string)=>timingSafeEqual(createHash('sha256').update(a).digest(),createHash('sha256').update(b).digest())
function previewGate(request:NextRequest):NextResponse|null{
  if(process.env.DEPLOY_TARGET!=='preview')return null
  const user=process.env.PREVIEW_AUTH_USER,password=process.env.PREVIEW_AUTH_PASSWORD
  if(!user?.trim()||!password?.trim())return new NextResponse(null,{status:503})
  const [scheme,value='']=(request.headers.get('authorization')||'').split(' ')
  let ok=false
  if(scheme==='Basic'&&value){
    const decoded=Buffer.from(value,'base64').toString('utf8'),i=decoded.indexOf(':')
    if(i>=0){
      const userOk=same(decoded.slice(0,i),user),passwordOk=same(decoded.slice(i+1),password)
      ok=userOk&&passwordOk
    }
  }
  return ok?null:new NextResponse(null,{status:401,headers:{'WWW-Authenticate':'Basic realm="Preview"'}})
}

// D8 — request-time gate (Next 16 `proxy`, formerly middleware). Server actions re-check role on every call; this
// only stops the staff/member shells being served to the wrong people.
// D52 — staff who open /account (My library, Account) are sent to /admin.
// Sprint 5.4 (D33, D40) — /admin, in both modes: signed out → sign-in (keeping the page); a member → /staff-only
// ("not available", no admin chrome, no data); staff → through. There is no security-code step. Mocks off, the
// session is refreshed here from verified claims, the role read from public.profiles and the staff session must be
// inside its time box (lib/staff-session.ts), else sign-in again.
export async function proxy(request:NextRequest){
  const gate=previewGate(request)
  if(gate)return gate
  const {pathname}=request.nextUrl
  const to=(path:string)=>NextResponse.redirect(new URL(path,request.url))
  const isAdmin=pathname==='/admin'||pathname.startsWith('/admin/')
  const isAccount=pathname==='/account'||pathname.startsWith('/account/')
  if(!mocksOn()){
    // Static files and build assets carry no session work.
    if(pathname.startsWith('/_next/')||/\.[a-z0-9]{2,5}$/i.test(pathname))return NextResponse.next()
    const {response,userId,role,startedAt}=await refreshSession(request,{staff:isAdmin||isAccount})
    syncHint(request,response,!!userId)
    if(isAdmin){
      const g=adminGate({signedIn:!!userId,role,startedAt})
      if(userId)syncStaffHint(request,response,g==='ok'&&(role==='owner'||role==='assistant')?role:null)
      if(g!=='ok')return redirectWith(response,new URL(adminGateTarget(g,pathname),request.url))
      response.headers.set('Cache-Control','private, no-store')
      return response
    }
    if(isAccount&&!userId)return redirectWith(response,new URL('/sign-in?next='+encodeURIComponent(pathname),request.url))
    // D52 — staff always land in admin: the member pages are not theirs.
    if(isAccount&&(role==='owner'||role==='assistant'))return redirectWith(response,new URL('/admin',request.url))
    return response
  }
  const id=reviewOn()?parseIdentity(request.cookies.get('rts-review')?.value):'visitor'
  const staff=id==='owner'||id==='assistant'
  if(isAdmin&&!staff){
    // Review identities have no session age: the gate is the role only (D6).
    return to(adminGateTarget(id==='visitor'?'sign-in':'not-staff',pathname))
  }
  if(isAccount&&staff)return to('/admin')
  if(isAccount&&!(isMemberIdentity(id)||staff))
    return to('/sign-in?next='+encodeURIComponent(pathname))
  return NextResponse.next()
}
