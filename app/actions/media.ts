'use server'
// D6 — Server Action wrappers. Same names and signatures as lib/services/media; the service
// runs inside the request context (identity, MFA, ?mockError, ?mockUpload) and re-checks permissions itself.
// TODO(backend): server-only — validate inputs with zod at this boundary before calling Supabase.
import {updateTag} from 'next/cache'
import * as svc from '@/lib/services/media'
import {withRequest} from '@/lib/services/request'
import type {Result} from '@/lib/types'
// D7 — read-your-own-writes: expire the slot's public cache tag after a successful change.
async function expireSlot<T>(p:Promise<Result<T>>,key:string){const r=await p;if(r.ok)updateTag('slot:'+key);return r}

export async function listImageSections(...args:Parameters<typeof svc.listImageSections>){return withRequest(()=>svc.listImageSections(...args))}
export async function getSlot(...args:Parameters<typeof svc.getSlot>){return withRequest(()=>svc.getSlot(...args))}
export async function requestImageUpload(...args:Parameters<typeof svc.requestImageUpload>){return withRequest(()=>svc.requestImageUpload(...args))}
export async function finaliseImageUpload(...args:Parameters<typeof svc.finaliseImageUpload>){return withRequest(()=>svc.finaliseImageUpload(...args))}
export async function assignSlot(...args:Parameters<typeof svc.assignSlot>){return expireSlot(withRequest(()=>svc.assignSlot(...args)),args[0])}
export async function resetSlot(...args:Parameters<typeof svc.resetSlot>){return expireSlot(withRequest(()=>svc.resetSlot(...args)),args[0])}
// An asset can only be deleted while no slot uses it, so no public tag changes.
export async function deleteAsset(...args:Parameters<typeof svc.deleteAsset>){return withRequest(()=>svc.deleteAsset(...args))}
export async function listSlotHistory(...args:Parameters<typeof svc.listSlotHistory>){return withRequest(()=>svc.listSlotHistory(...args))}
