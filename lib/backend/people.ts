import 'server-only'
import {userClient} from '../supabase/server'
import {UserError} from '../services/errors'
import {actor} from '../services/store'
import {PROFILE_COLUMNS,toMember,type ProfileRow} from '../services/live-auth'
import {check,list,MISSING} from './errors'
import type {Cols,FunctionRow,IdRow} from './rows'
import type {ActivityEntry,MemberProfile} from '../types'
import type {ActivityCursor} from '../activity-page'

// PLAN.md Sprint 5.5a (D37, D41, D42, F-15) — members, access, the team and the activity log with mocks off. Every call
// uses the signed-in user's client: staff read profiles and entitlements, the owner grants and revokes access and
// changes the team, only the owner reads progress of others and the activity log (0004, 0008).

const db=()=>userClient()
const me=()=>actor()?.member.id
/** Lookup tables are built without a prototype (no inherited keys) but returned as ordinary objects: React refuses to
 *  send null-prototype objects to the browser, which broke the whole admin workspace live (14 Dec 2026). */
const plain=<T,>(o:Record<string,T>):Record<string,T>=>Object.fromEntries(Object.entries(o))

/** The signed-in person renames themselves (0004: `profiles_update_own`, column grant on full_name). Returns the profile. */
export async function renameSelf(name:string):Promise<MemberProfile>{
  const uid=me()
  if(!uid)throw new UserError('Please sign in to continue.')
  const c=await db()
  const row=check(await c.from('profiles').update({full_name:name}).eq('id',uid).select(PROFILE_COLUMNS).maybeSingle<ProfileRow>())
  if(!row)throw new UserError(MISSING)
  return toMember(row)
}

/** Everyone the staff may see (0004: staff read all profiles), oldest first. */
export async function loadPeople():Promise<MemberProfile[]>{
  const c=await db()
  return list<ProfileRow>(await c.from('profiles').select(PROFILE_COLUMNS).order('created_at').limit(5000)).map(toMember)
}

/** Active entitlements as member id → tier ids. */
export async function loadAccess():Promise<Record<string,string[]>>{
  const c=await db()
  const rows=list<Cols<'entitlements','user_id'|'tier_id'>>(await c.from('entitlements').select('user_id,tier_id').is('revoked_at',null))
  const out:Record<string,string[]>=Object.create(null)
  for(const r of rows)(out[r.user_id]??=[]).push(r.tier_id)
  return plain(out)
}

/** Listening positions as "member:lesson" → seconds. RLS gives the owner everyone's and anyone else only their own. */
export async function loadProgress():Promise<Record<string,number>>{
  const c=await db()
  const rows=list<Cols<'lesson_progress','user_id'|'lesson_id'|'position_seconds'>>(await c.from('lesson_progress').select('user_id,lesson_id,position_seconds'))
  const out:Record<string,number>=Object.create(null)
  for(const r of rows)out[`${r.user_id}:${r.lesson_id}`]=r.position_seconds
  return plain(out)
}

/** Members whose name or email contains `q`. Characters that mean something in a PostgREST filter are dropped. */
export async function searchMembers(q:string):Promise<MemberProfile[]>{
  const c=await db(),s=q.replace(/[,()"\\%_*]/g,' ').trim()
  let query=c.from('profiles').select(PROFILE_COLUMNS).eq('role','member').order('created_at').limit(200)
  if(s)query=query.or(`full_name.ilike.*${s}*,preferred_name.ilike.*${s}*,email.ilike.*${s}*`)
  return list<ProfileRow>(await query).map(toMember)
}

/** A manual grant. A revoked entitlement is restored as it was (a purchase stays a purchase). */
export async function grantAccess(memberId:string,tierId:string){
  const c=await db()
  const row=check(await c.from('entitlements').select('user_id,revoked_at').eq('user_id',memberId).eq('tier_id',tierId).maybeSingle<Cols<'entitlements','user_id'|'revoked_at'>>())
  if(row){
    if(row.revoked_at)check(await c.from('entitlements').update({revoked_at:null}).eq('user_id',memberId).eq('tier_id',tierId))
    return
  }
  check(await c.from('entitlements').insert({user_id:memberId,tier_id:tierId,source:'manual_grant',granted_by:me()}),{missing:MISSING})
}

/** Revokes without deleting: the purchase history stays. */
export async function removeAccess(memberId:string,tierId:string){
  const c=await db()
  check(await c.from('entitlements').update({revoked_at:new Date().toISOString()}).eq('user_id',memberId).eq('tier_id',tierId).is('revoked_at',null))
}

/** D42 — no invitation email yet (that would need the service role, D37): the person signs up on the website first, then
 *  the owner adds them here and their role changes through public.set_role. */
export async function addAssistant(email:string){
  const c=await db()
  const row=check(await c.from('profiles').select('id,role').ilike('email',email.replace(/[\\%_]/g,'\\$&')).maybeSingle<Cols<'profiles','id'|'role'>>())
  if(!row)throw new UserError('There is no account with this email yet. Ask them to sign up on the website first, then add them again.')
  if(row.role==='assistant'||row.role==='owner')throw new UserError('They are already on the team.')
  check(await c.rpc('set_role',{target:row.id,new_role:'assistant'}))
}

export const LAST_OWNER='The last owner can\'t be removed.'
export const NOT_YOURSELF='You can\'t remove yourself from the team.'
export const BAD_CURSOR='This list has changed. Start again from the newest activity.'
/** F-15 — demotes to member and ends their sessions (public.remove_staff, one transaction). The app refuses the last
 *  owner and the caller first, so the screen gets the plain reason; the database refuses both again. */
export async function removeStaff(id:string){
  if(id===me())throw new UserError(NOT_YOURSELF)
  const c=await db()
  const owners=list<IdRow>(await c.from('profiles').select('id').eq('role','owner'))
  if(owners.some(o=>o.id===id)&&owners.length<=1)throw new UserError(LAST_OWNER)
  check(await c.rpc('remove_staff',{target:id}),{missing:MISSING})
}

// ---------- Activity (owner only) -----------------------------------------------------------------------------
type AuditRow=FunctionRow<'admin_activity_page'>
const TABLES:Record<string,string>={audio_categories:'Category',audio_tracks:'Audio',tiers:'Tier',tier_prices:'Price',course_modules:'Module',lessons:'Lesson',
  entitlements:'Access',pages:'Page',site_settings:'Settings',profiles:'Team'}
/** A plain "what" for a row: status changes, prices, access and team changes are named; other edits are "Saved". */
function what(r:AuditRow):string{
  if(r.table_name==='tier_prices')return 'Price'
  if(r.table_name==='entitlements')return 'Access'
  if(r.table_name==='profiles')return 'Team'
  if(r.action==='delete')return 'Delete permanently'
  if(r.action==='insert')return 'Created'
  if(r.fields.includes('status'))return 'Status'
  if(r.fields.includes('sort_order')&&r.fields.length===1)return 'Order'
  if(r.fields.some(f=>f.startsWith('transcript')))return 'Transcript'
  return 'Saved'
}
/** The audit log (public.admin_activity_page, 0015: ids only, no personal data), newest first by (created_at, id),
 *  `max` rows strictly after `before`; named with what the owner can already see: her team and her content.
 *  `titles` maps content ids to titles; `names` maps people ids to names. */
export async function loadActivity(titles:Map<string,string>,names:Map<string,string>,o:{max?:number;before?:ActivityCursor|null}={}):Promise<ActivityEntry[]>{
  const b=o.before??null
  // Database ids are numbers; any other id in a cursor didn't come from this log.
  if(b?.id&&!/^\d{1,18}$/.test(b.id))throw new UserError(BAD_CURSOR)
  const c=await db()
  const rows=list<AuditRow>(await c.rpc('admin_activity_page',{max_rows:o.max??25,...(b&&{before_at:b.at}),...(b?.id&&{before_id:Number(b.id)})}))
  return rows.map(r=>({
    id:String(r.id),
    actorName:r.actor?names.get(r.actor)||'Former team member':'System',
    action:what(r),
    target:(r.row_id&&titles.get(r.row_id))||TABLES[r.table_name]||r.table_name,
    createdAt:r.created_at,
  }))
}

// ---------- Dashboard -----------------------------------------------------------------------------------------
export async function countMembers():Promise<number>{
  const c=await db()
  const r=await c.from('profiles').select('id',{count:'exact',head:true}).eq('role','member')
  check(r)
  return r.count??0
}
/** Paid purchases in the last `days` days (RLS: the owner reads all purchases). */
export async function countPurchases(days:number):Promise<number>{
  const c=await db()
  const r=await c.from('purchases').select('id',{count:'exact',head:true}).eq('status','paid').gte('created_at',new Date(Date.now()-days*86_400_000).toISOString())
  check(r)
  return r.count??0
}
