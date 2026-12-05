// PLAN.md Sprint 5.4 (D33, D39 follow-up D40) — the rules for a staff session, in one place. Pure: used by proxy.ts
// (which pages open) and by the services (which actions run), so both apply the same limit.
import type {Role} from './types'

/** A staff session older than this, counted from sign-in, is refused for admin work (D40). Supabase's own time-boxed
 *  sessions need the Pro plan, so the app enforces the limit itself. Members are not affected. */
export const STAFF_SESSION_HOURS=12
const LIMIT_MS=STAFF_SESSION_HOURS*60*60*1000

export const isStaffRole=(role:Role|null|undefined):role is 'owner'|'assistant'=>role==='owner'||role==='assistant'

/** True while a staff session is inside its time box. An unknown start fails closed: the person signs in again. */
export function staffSessionFresh(startedAt:string|number|null|undefined,now=Date.now()):boolean{
  if(startedAt===null||startedAt===undefined)return false
  const t=typeof startedAt==='number'?startedAt:Date.parse(startedAt)
  if(!Number.isFinite(t))return false
  // A start in the future (clock skew) of more than a minute is not trusted either.
  return t<=now+60_000&&now-t<LIMIT_MS
}

export type AdminGate='ok'|'sign-in'|'not-staff'|'session-ended'
/** Who may open an /admin page: anyone signed out signs in; a member sees "not available"; staff need a fresh session. */
export function adminGate(o:{signedIn:boolean;role:Role|null|undefined;startedAt?:string|number|null;now?:number}):AdminGate{
  if(!o.signedIn)return 'sign-in'
  if(!isStaffRole(o.role))return 'not-staff'
  return staffSessionFresh(o.startedAt,o.now)?'ok':'session-ended'
}

/** Where a refused /admin request goes. `path` is the admin path asked for (same origin, from the request URL). */
export function adminGateTarget(gate:Exclude<AdminGate,'ok'>,path:string):string{
  if(gate==='not-staff')return '/staff-only'
  return '/sign-in?next='+encodeURIComponent(path)+(gate==='session-ended'?'&ended=1':'')
}

/** The message an admin action returns when the staff session has run out. */
export const SESSION_ENDED='Your admin session has ended. Please sign in again.'
/** The message an admin action returns to anyone who isn't staff. */
export const TEAM_ONLY='This area is for the Reset to Sovereignty team only.'
