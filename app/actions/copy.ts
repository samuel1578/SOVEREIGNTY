'use server'
// PLAN.md Sprint 5.5b (D6, D39) — Server Action wrappers for site copy. The service re-checks the caller's role and the
// arguments; a draft save touches no public tag, and a publish expires only that page's tag (D7 read-your-own-writes).
import {updateTag} from 'next/cache'
import * as svc from '@/lib/services/copy'
import {withRequest} from '@/lib/services/request'
import {slotTag} from '@/lib/images'

export async function getDraftCopy(...args:Parameters<typeof svc.getDraftCopy>){return withRequest(()=>svc.getDraftCopy(...args))}
export async function saveCopyDraft(...args:Parameters<typeof svc.saveCopyDraft>){return withRequest(()=>svc.saveCopyDraft(...args))}
export async function discardPage(...args:Parameters<typeof svc.discardPage>){return withRequest(()=>svc.discardPage(...args))}
export async function publishPage(...args:Parameters<typeof svc.publishPage>){
  const r=await withRequest(()=>svc.publishPage(...args))
  // public.publish_page publishes the page's text and images together (0014), so both tags expire.
  if(r.ok&&r.data.length)[...svc.copyTags(String(args[0])),slotTag(String(args[0]))].forEach(t=>updateTag(t))
  return r
}
