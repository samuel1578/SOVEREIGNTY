import 'server-only'
import {UserError} from '../services/errors'
import {TEAM_ONLY} from '../staff-session'

// PLAN.md Sprint 5.5a, rule 11 — a database refusal becomes one of the app's plain sentences. SQL text, constraint
// names, column names and hints never reach the browser: anything not recognised here becomes an ordinary error,
// which result() logs with a reference and shows as "Something went wrong on our side".

export type DbError={code?:string;message?:string}
export const MISSING='Nothing here yet.'
export const NOT_VALID='Some of these details are not valid. Check them and try again.'
export const OWNER_ONLY='Only the owner can do this.'
export const STALE='This changed since you opened it. Reload the page and try again.'

/** Sentences raised by our own SQL (0004, 0008) that were written for people. Only these are shown as they are. */
const OWN=new Set([
  'Only the owner can delete audio files.',
  'Only the owner can change the transcript of live content.',
  'The last owner can\'t be removed.',
  'You can\'t remove yourself from the team.',
  'You can\'t end your own sessions here.',
  'Only the owner can change prices.',
  'Only the owner can change the team.',
  'Only the owner can change roles.',
  'Only the owner can see the activity log.',
  'There is no draft to approve.',
  'There is no draft to discard.',
  'Only the owner can discard a transcript draft.',
  'A price must be at least 1p.',
])

/** What a refusal means in this action, where the default wording would be vague. */
export type Meaning={duplicate?:string;inUse?:string;missing?:string;stale?:string}

/** Turns a database error into a UserError the person can act on, or a scrubbed Error (logged, never shown). */
export function dbError(e:DbError,m:Meaning={}):Error{
  const code=e.code??'',msg=e.message??''
  switch(code){
    case '42501':
      if(msg==='This area is for the team only.')return new UserError(TEAM_ONLY)
      return new UserError(OWN.has(msg)?msg:OWNER_ONLY)
    case '23505':return new UserError(m.duplicate??'This is already in use. Choose another.')
    case '23503':return new UserError(m.inUse??m.missing??MISSING)
    case 'P0002':case 'PGRST116':return new UserError(m.missing??MISSING)
    case 'RT409':return new UserError(m.stale??STALE,undefined,'conflict')
    case '22023':return new UserError(OWN.has(msg)?msg:NOT_VALID)
    case '23514':case '23502':case '22001':case '22P02':case '22007':case '22008':case '23P01':return new UserError(NOT_VALID)
    default:
      // The code only: the message may hold SQL, table or column names.
      return Object.assign(new Error(`database error ${code||'unknown'}`),{code})
  }
}

/** Throws the mapped error when a Supabase call failed; returns the data otherwise. */
export function check<T>(r:{data:T;error:DbError|null},m?:Meaning):T{
  if(r.error)throw dbError(r.error,m)
  return r.data
}

/** Rows of a read, typed by the caller from the generated schema (./rows, lib/database.types.ts). */
export function list<T>(r:{data:unknown;error:DbError|null},m?:Meaning):T[]{
  if(r.error)throw dbError(r.error,m)
  return (Array.isArray(r.data)?r.data:[]) as T[]
}
