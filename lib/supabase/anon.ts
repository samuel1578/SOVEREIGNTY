import 'server-only'
import {createClient,type SupabaseClient} from '@supabase/supabase-js'
import {requireEnv} from '../env'

// PLAN.md Sprint 5.5b (D7, D39 §3) — the cookie-less client for public cached reads. It sends the publishable key and no
// session, so the database sees `anon`: RLS and column grants decide what it reads (published values only). It never
// reads cookies, so it can run inside 'use cache'.
let client:SupabaseClient|undefined
export function anonClient():SupabaseClient{
  return client??=createClient(requireEnv('NEXT_PUBLIC_SUPABASE_URL'),requireEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'),{
    auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},
  })
}
