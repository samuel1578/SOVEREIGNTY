import 'server-only'
import {store,identity} from './store'
import type {AudioItem,CourseModule,Lesson,Tier} from '../types'
// F-18 — what may leave the server on a public read. Drafts and archived content are admin-only (getWorkspace).
// One exception: someone who already owns a tier keeps it (and its published lessons) after it is archived.
export const ownsTier=(tierId:string)=>!!store.access[identity()]?.includes(tierId)
export const tierVisible=(t:Tier|undefined):t is Tier=>t?.status==='published'||t?.status==='archived'&&ownsTier(t.id)
const tierOf=(id:string)=>store.tiers.find(t=>t.id===id)
export const moduleVisible=(m:CourseModule|undefined):m is CourseModule=>m?.status==='published'&&tierVisible(tierOf(m.tierId))
/** A lesson needs all three: itself, its module and its tier. */
export const lessonVisible=(l:Lesson|undefined):l is Lesson=>l?.status==='published'&&moduleVisible(store.modules.find(m=>m.id===l.moduleId&&m.tierId===l.tierId))
/** F-02 — removes staff-only transcript data from a public row. `showText` is the entitlement decision. The status only
 *  says whether approved text exists, so a visitor can't tell that a draft is being worked on. */
export function publicTranscript<T extends AudioItem|Lesson>(row:T,showText:boolean):T{
  const out={...row,transcriptMd:showText?row.transcriptMd:undefined,transcriptStatus:row.transcriptMd?'approved':'none'}
  delete out.transcriptDraftMd
  if('transcriptReplaced' in out)delete out.transcriptReplaced
  return out
}
