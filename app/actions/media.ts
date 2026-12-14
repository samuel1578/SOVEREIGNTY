'use server'
// D6 — Server Action wrappers. Same names and signatures as lib/services/media; the service
// runs inside the request context (identity, MFA, ?mockError, ?mockUpload) and re-checks permissions itself.
// TODO(backend): server-only — validate inputs with zod at this boundary before calling Supabase.
import {updateTag} from 'next/cache'
import * as svc from '@/lib/services/media'
import {withRequest} from '@/lib/services/request'
import type {Result} from '@/lib/types'
import {mocksOn} from '@/lib/runtime-target'
import {slotTag} from '@/lib/images'
import {copyTags} from '@/lib/services/copy'
// D7 — read-your-own-writes. Mocks on, a change shows at once, so it expires its page's `slots:` tag. Mocks off a change
// is a draft (D39) and touches no public tag; publishing expires the page's text and image tags.
async function expireSlot<T>(p:Promise<Result<T>>,key:string){const r=await p;if(r.ok&&mocksOn())updateTag(svc.slotTagOf(key));return r}

export async function listImageSections(...args:Parameters<typeof svc.listImageSections>){return withRequest(()=>svc.listImageSections(...args))}
export async function getSlot(...args:Parameters<typeof svc.getSlot>){return withRequest(()=>svc.getSlot(...args))}
export async function requestImageUpload(...args:Parameters<typeof svc.requestImageUpload>){return withRequest(()=>svc.requestImageUpload(...args))}
export async function finaliseImageUpload(...args:Parameters<typeof svc.finaliseImageUpload>){return withRequest(()=>svc.finaliseImageUpload(...args))}
export async function assignSlot(...args:Parameters<typeof svc.assignSlot>){return expireSlot(withRequest(()=>svc.assignSlot(...args)),args[0])}
export async function resetSlot(...args:Parameters<typeof svc.resetSlot>){return expireSlot(withRequest(()=>svc.resetSlot(...args)),args[0])}
// An asset can only be deleted while no slot uses it, so no public tag changes.
export async function deleteAsset(...args:Parameters<typeof svc.deleteAsset>){return withRequest(()=>svc.deleteAsset(...args))}
export async function discardSlotDraft(...args:Parameters<typeof svc.discardSlotDraft>){return withRequest(()=>svc.discardSlotDraft(...args))}
export async function publishImages(...args:Parameters<typeof svc.publishImages>){
  const r=await withRequest(()=>svc.publishImages(...args))
  const page=svc.sectionPage(String(args[0]))
  if(r.ok&&r.data.length&&page)[...copyTags(page),slotTag(page)].forEach(t=>updateTag(t))
  return r
}
export async function listSlotHistory(...args:Parameters<typeof svc.listSlotHistory>){return withRequest(()=>svc.listSlotHistory(...args))}
