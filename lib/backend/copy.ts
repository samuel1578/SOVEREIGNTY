import 'server-only'
import {userClient} from '../supabase/server'
import {anonClient} from '../supabase/anon'
import {check,list} from './errors'

// PLAN.md Sprint 5.5b (D39) — site copy with mocks off. Writes use the signed-in user's client (D37); the functions in
// 0006 check the role. Public reads use the anon client and see published values only.

export const STALE_COPY='This text changed since you opened it. Reload the page and review it again.'
export type DraftRow={key:string;page:string;draft_value:string|null;published_value:string|null;updated_at:string;published_at:string|null}

/** Published values of one page (anon; cacheable). */
export async function loadPublished(page:string):Promise<{key:string;published_value:string|null}[]>{
  return list(await anonClient().from('site_copy').select('key,published_value').eq('page',page))
}
/** Every stored row of one page, drafts included (staff only, through public.admin_site_copy). */
export async function loadDrafts(page:string):Promise<DraftRow[]>{
  return list<DraftRow>(await (await userClient()).rpc('admin_site_copy',{copy_page:page}))
}
/** Saves a draft over the version the editor loaded (undefined: the key had no row). Returns the new version, as the
 *  database sent it. */
export async function saveDraft(key:string,page:string,value:string|null,expected:string|undefined):Promise<string>{
  return check(await (await userClient()).rpc('save_copy_draft',{copy_key:key,copy_page:page,value,expected:expected??null}),{stale:STALE_COPY}) as string
}
export async function publish(page:string):Promise<string[]>{
  return list<string>(await (await userClient()).rpc('publish_page',{copy_page:page}))
}
export async function discard(page:string):Promise<string[]>{
  return list<string>(await (await userClient()).rpc('discard_page',{copy_page:page}))
}
