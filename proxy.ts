import {NextResponse,type NextRequest} from 'next/server'
import {createHash,timingSafeEqual} from 'node:crypto'
import {reviewOn} from './lib/runtime-target'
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

// D8 — request-time gate (Next 16 `proxy`, formerly middleware). Server actions re-check role and
// MFA on every call; this only stops the staff/member shells being served to the wrong people.
// TODO(backend): Supabase — refresh the session (updateSession) and read role + aal2 from verified claims.
export function proxy(request:NextRequest){
  const gate=previewGate(request)
  if(gate)return gate
  const {pathname}=request.nextUrl
  const id=reviewOn()?parseIdentity(request.cookies.get('rts-review')?.value):'visitor'
  const staff=id==='owner'||id==='assistant'
  const to=(path:string)=>NextResponse.redirect(new URL(path,request.url))
  if(pathname==='/admin'||pathname.startsWith('/admin/')){
    if(pathname==='/admin/security')return NextResponse.next()
    if(!staff)return to('/admin/security')
    if(request.cookies.get('rts-mfa')?.value!==id)return to('/admin/security?next='+encodeURIComponent(pathname))
  }
  if((pathname==='/account'||pathname.startsWith('/account/'))&&!(isMemberIdentity(id)||staff))
    return to('/sign-in?next='+encodeURIComponent(pathname))
  return NextResponse.next()
}
