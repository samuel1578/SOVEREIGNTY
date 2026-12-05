import {createServerClient} from '@supabase/ssr'
import {NextResponse,type NextRequest} from 'next/server'
import {SITE_URL} from '../config'
import type {Role} from '../types'

// Sprint 5.3 — runs in proxy.ts on every request with mocks off: refreshes the Supabase session cookies and says
// who is signed in. The user id comes from verified claims (getClaims checks the JWT signature), never from a
// cookie the browser could edit. On /admin pages only (Sprint 5.4), the role is read from public.profiles and the staff
// session's start from auth.sessions (public.session_started_at, migration 0007); every action re-checks both (D33, D40).

/** A UI hint for the browser (the session cookies are httpOnly): '1' while signed in. It grants nothing. */
export const AUTH_HINT='rts-auth'
/** The staff role proxy.ts last verified on an /admin page, for the navigation only. It grants nothing. */
export const STAFF_HINT='rts-staff'
const OPTIONS={httpOnly:true,secure:SITE_URL.startsWith('https://'),sameSite:'lax' as const,path:'/'}

/** `role` and `startedAt` are read only when asked for (`staff`), and are null when unknown or on any error. */
export type ProxySession={response:NextResponse;userId:string|null;role:Role|null;startedAt:string|null}

export async function refreshSession(request:NextRequest,o:{staff?:boolean}={}):Promise<ProxySession>{
  let response=NextResponse.next({request})
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL?.trim(),key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim()
  // Not configured: nobody is signed in (fail closed). /api/health reports the missing variables.
  if(!url||!key)return {response,userId:null,role:null,startedAt:null}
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
  let role:Role|null=null,startedAt:string|null=null
  if(o.staff&&userId){
    try{
      const {data}=await supabase.from('profiles').select('role').eq('id',userId).maybeSingle<{role:Role}>()
      role=data?.role??null
      if(role==='owner'||role==='assistant'){
        const {data:started,error}=await supabase.rpc('session_started_at')
        startedAt=!error&&typeof started==='string'?started:null
      }
    }catch{role=null;startedAt=null}
  }
  return {response,userId,role,startedAt}
}

/** Keeps the browser hint in step with the verified session. */
export function syncHint(request:NextRequest,response:NextResponse,signedIn:boolean){
  const has=request.cookies.get(AUTH_HINT)?.value==='1'
  if(signedIn&&!has)response.cookies.set(AUTH_HINT,'1',{...OPTIONS,httpOnly:false})
  if(!signedIn&&has)response.cookies.set(AUTH_HINT,'',{...OPTIONS,httpOnly:false,maxAge:0})
  if(!signedIn)syncStaffHint(request,response,null)
}
/** The staff navigation hint: set to the verified staff role, cleared for anyone else. */
export function syncStaffHint(request:NextRequest,response:NextResponse,role:'owner'|'assistant'|null){
  const has=request.cookies.get(STAFF_HINT)?.value
  if(role&&has!==role)response.cookies.set(STAFF_HINT,role,{...OPTIONS,httpOnly:false})
  if(!role&&has)response.cookies.set(STAFF_HINT,'',{...OPTIONS,httpOnly:false,maxAge:0})
}

/** A redirect that keeps any refreshed session cookies. */
export function redirectWith(from:NextResponse,to:URL){
  const r=NextResponse.redirect(to)
  for(const c of from.cookies.getAll())r.cookies.set(c)
  return r
}
