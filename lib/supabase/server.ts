import 'server-only'
import {createServerClient} from '@supabase/ssr'
import {cookies} from 'next/headers'
import {requireEnv} from '../env'
import {SITE_URL} from '../config'

// Sprint 5.3 — the signed-in user's Supabase client (publishable key + the session cookies). Every query through it
// runs under RLS as that user (docs/DECISIONS.md D37: admin writes use this client, never the service role).
// For Server Actions and Route Handlers, which may set cookies. In a Server Component the session can't be
// written back; proxy.ts refreshes it on every request instead.

/** Session cookies are httpOnly: the site has no browser Supabase client, so no script needs to read them (D38). */
export const SESSION_COOKIE_OPTIONS={httpOnly:true,secure:SITE_URL.startsWith('https://'),sameSite:'lax' as const,path:'/'}

export async function userClient(){
  const jar=await cookies()
  return createServerClient(requireEnv('NEXT_PUBLIC_SUPABASE_URL'),requireEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'),{
    cookieOptions:SESSION_COOKIE_OPTIONS,
    cookies:{
      getAll:()=>jar.getAll(),
      setAll:list=>{
        try{for(const {name,value,options} of list)jar.set(name,value,{...options,...SESSION_COOKIE_OPTIONS})}
        catch{/* Server Component: read-only cookies; proxy.ts writes the refreshed session. */}
      },
    },
  })
}
