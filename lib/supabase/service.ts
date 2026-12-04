import 'server-only'
import {createClient,type SupabaseClient} from '@supabase/supabase-js'
import {requireEnv} from '../env'

// The service-role client. It BYPASSES row level security and the guard triggers, so it is for server work that no
// signed-in user does: shared rate limits now; the Stripe webhook, staff invites and jobs later.
// docs/DECISIONS.md D37: admin writes (Sprint 5.5) use the signed-in user's client, NEVER this one.
let client:SupabaseClient|undefined
export function serviceClient():SupabaseClient{
  return client??=createClient(requireEnv('NEXT_PUBLIC_SUPABASE_URL'),requireEnv('SUPABASE_SECRET_KEY'),{
    auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},
  })
}
