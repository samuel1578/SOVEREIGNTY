import 'server-only'
import {result} from './store'
import {UserError} from './errors'
import * as courses from './courses'
import * as member from './member'
import {getSession} from './auth'
import {listAudio} from './audio'
import type {LessonProgress,Result} from '../types'

// Gate 1 B1 (docs/reports/member-live-test-2026-12-10.md) — one server action per page. React runs server actions one
// at a time, so a page that asked for five reads waited for five round trips (twice, while the role settled). Each
// function here loads everything one page needs in a single action, with the reads in parallel on the server.
// Nothing is read directly: every part is the existing per-item service (lib/services/courses.ts, member.ts, auth.ts,
// audio.ts), so its guard, the live actor, RLS and the visibility and entitlement rules apply exactly as before. A
// visitor or member gets the same data the separate actions gave them, no more. The first failing part fails the page.
const LIVE={live:true}

/** A part's data, or its error as the page's error (the part already logged it with a reference). */
async function take<T>(p:Promise<Result<T>>):Promise<T>{
  const r=await p
  if(!r.ok)throw new UserError(r.error)
  return r.data
}
/** The member's progress on these lessons, in the same order; empty when there are none. */
const progressOf=(ids:string[]):Promise<LessonProgress[]>=>ids.length?take(member.listProgress(ids)):Promise.resolve([])

/** The lesson page (`/courses/[tier]/learn/[lesson]`): tier, lesson (with its transcript only for a preview or an
 *  owner), modules, the outline, whether the caller owns the tier, and their progress on the tier's lessons. */
export const learnPage=(key:string,slug:string)=>result(async()=>{
  const [tier,lesson,modules,lessons,owned]=await Promise.all([
    take(courses.getTier(key)),take(courses.getLesson(key,slug)),take(courses.listModules(key)),take(courses.listLessons(key)),take(member.getEntitlement(key)),
  ])
  const progress=tier&&lesson?await progressOf(lessons.map(l=>l.id)):[]
  return {tier:tier??null,lesson:lesson??null,modules,lessons,owned,progress}
},LIVE)
export type LearnPage=Awaited<ReturnType<typeof learnPage>> extends Result<infer T>?T:never

/** The tier page (`/courses/[tier]`): tier, modules, outline, ownership, progress (owners only), and the tier list and
 *  library that "Explore other tiers" shows. */
export const tierPage=(key:string)=>result(async()=>{
  const [tier,modules,lessons,owned,tiers,library]=await Promise.all([
    take(courses.getTier(key)),take(courses.listModules(key)),take(courses.listLessons(key)),take(member.getEntitlement(key)),
    take(courses.listTiers()),take(member.getLibrary()),
  ])
  const progress=tier&&owned?await progressOf(lessons.map(l=>l.id)):[]
  return {tier:tier??null,modules,lessons,owned,progress,others:{tiers,library}}
},LIVE)
export type TierPage=Awaited<ReturnType<typeof tierPage>> extends Result<infer T>?T:never

/** The tier list with the caller's library, for a tier grid (courses page, "Explore other tiers"). */
export const tierGrid=()=>result(async()=>{
  const [tiers,library]=await Promise.all([take(courses.listTiers()),take(member.getLibrary())])
  return {tiers,library}
},LIVE)
export type TierGridData=Awaited<ReturnType<typeof tierGrid>> extends Result<infer T>?T:never

/** My library (`/account/library`): session, owned tiers, all tiers, what to continue, free audio, and for each owned
 *  tier its outline and the member's progress (the "Next up" lines), plus the lesson being continued. */
export const libraryPage=()=>result(async()=>{
  const [session,library,tiers,resume,audio]=await Promise.all([
    take(getSession()),take(member.getLibrary()),take(courses.listTiers()),take(member.getContinueListening()),take(listAudio({})),
  ])
  const [outlines,resumeLesson]=await Promise.all([
    Promise.all(library.map(async t=>{const lessons=await take(courses.listLessons(t.key));return [t.key,{lessons,progress:await progressOf(lessons.filter(l=>l.status==='published').map(l=>l.id))}] as const})),
    resume?.kind==='lesson'?take(courses.getLesson(resume.tierKey,resume.lessonSlug)):Promise.resolve(null),
  ])
  return {session,library,tiers,resume,audio,outlines:Object.fromEntries(outlines),resumeLesson:resumeLesson??null}
},LIVE)
export type LibraryPage=Awaited<ReturnType<typeof libraryPage>> extends Result<infer T>?T:never

/** The account page: session, purchase lines, tiers (for the purchase artwork). */
export const accountPage=()=>result(async()=>{
  const [session,purchases,tiers]=await Promise.all([take(getSession()),take(member.listPurchases()),take(courses.listTiers())])
  return {session,purchases,tiers}
},LIVE)
export type AccountPage=Awaited<ReturnType<typeof accountPage>> extends Result<infer T>?T:never
