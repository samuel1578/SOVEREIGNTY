import {createServerClient} from '@supabase/ssr'
import {NextResponse,type NextRequest} from 'next/server'
import {SITE_URL} from '../config'

// Sprint 5.3 — runs in proxy.ts on every request with mocks off: refreshes the Supabase session cookies and says
// who is signed in. The user id comes from verified claims (getClaims checks the JWT signature), never from a
// cookie the browser could edit. Roles are NOT decided here: services read them from public.profiles (D33, F-15).

/** A UI hint for the browser (the session cookies are httpOnly): '1' while signed in. It grants nothing. */
export const AUTH_HINT='rts-auth'
const OPTIONS={httpOnly:true,secure:SITE_URL.startsWith('https://'),sameSite:'lax' as const,path:'/'}

export type ProxySession={response:NextResponse;userId:string|null}

export async function refreshSession(request:NextRequest):Promise<ProxySession>{
  let response=NextResponse.next({request})
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL?.trim(),key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim()
  // Not configured: nobody is signed in (fail closed). /api/health reports the missing variables.
  if(!url||!key)return {response,userId:null}
  const supabase=createServerClient(url,key,{
    cookieOptions:OPTIONS,
    cookies:{
      getAll:()=>request.cookies.getAll(),
      setAll:(list,headers)=>{
        for(const {name,value} of list)request.cookies.set(name,value)
        response=NextResponse.next({request})
        for(const {name,value,options} of list)response.cookies.set(name,value,{...options,...OPTIONS})
        for(const [k,v] of Object.entries(headers??{}))response.headers.set(k,v)
      },
    },
  })
  let userId:string|null=null
  try{
    const {data}=await supabase.auth.getClaims()
    const sub=data?.claims?.sub
    userId=typeof sub==='string'&&sub?sub:null
  }catch{userId=null}
  return {response,userId}
}

/** Keeps the browser hint in step with the verified session. */
export function syncHint(request:NextRequest,response:NextResponse,signedIn:boolean){
  const has=request.cookies.get(AUTH_HINT)?.value==='1'
  if(signedIn&&!has)response.cookies.set(AUTH_HINT,'1',{...OPTIONS,httpOnly:false})
  if(!signedIn&&has)response.cookies.set(AUTH_HINT,'',{...OPTIONS,httpOnly:false,maxAge:0})
}

/** A redirect that keeps any refreshed session cookies. */
export function redirectWith(from:NextResponse,to:URL){
  const r=NextResponse.redirect(to)
  for(const c of from.cookies.getAll())r.cookies.set(c)
  return r
}
