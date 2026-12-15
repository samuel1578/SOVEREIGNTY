'use server'
// D6 — Server Action wrappers. Same names and signatures as lib/services/admin; the service
// runs inside the request context (the caller, ?mockError) and re-checks permissions itself.
// TODO(backend): server-only — validate inputs with zod at this boundary before calling Supabase.
import {updateTag} from 'next/cache'
import * as svc from '@/lib/services/admin'
import {withRequest} from '@/lib/services/request'
import {expiry,withExpiry} from '@/lib/services/expiry'
// D7, PLAN.md Sprint 5.5c — read-your-own-writes: a successful save expires exactly the public cache entries it
// touched, as lib/services/expiry.ts maps them (looked up before and after the write, in the same request).
type Name=keyof typeof expiry
async function run<K extends Name>(name:K,args:unknown[]):Promise<Awaited<ReturnType<(typeof svc)[K]>>>{
  type Out=Awaited<ReturnType<(typeof svc)[K]>>
  const fn=svc[name] as (...a:unknown[])=>Promise<{ok:boolean}>
  const out=await withRequest(async():Promise<unknown>=>{
    const {result,tags}=await withExpiry(expiry[name],args,()=>fn(...args))
    tags.forEach(t=>updateTag(t))
    return result
  })
  return out as Out
}

export async function getWorkspace(...args:Parameters<typeof svc.getWorkspace>){return run('getWorkspace',args)}
export async function requestUpload(...args:Parameters<typeof svc.requestUpload>){return run('requestUpload',args)}
export async function confirmUpload(...args:Parameters<typeof svc.confirmUpload>){return run('confirmUpload',args)}
export async function saveAudio(...args:Parameters<typeof svc.saveAudio>){return run('saveAudio',args)}
export async function saveCategory(...args:Parameters<typeof svc.saveCategory>){return run('saveCategory',args)}
export async function saveModule(...args:Parameters<typeof svc.saveModule>){return run('saveModule',args)}
export async function saveLesson(...args:Parameters<typeof svc.saveLesson>){return run('saveLesson',args)}
export async function setStatus(...args:Parameters<typeof svc.setStatus>){return run('setStatus',args)}
export async function setTierStatus(...args:Parameters<typeof svc.setTierStatus>){return run('setTierStatus',args)}
export async function removeAudio(...args:Parameters<typeof svc.removeAudio>){return run('removeAudio',args)}
export async function saveTranscript(...args:Parameters<typeof svc.saveTranscript>){return run('saveTranscript',args)}
export async function approveTranscript(...args:Parameters<typeof svc.approveTranscript>){return run('approveTranscript',args)}
export async function readTranscriptFile(...args:Parameters<typeof svc.readTranscriptFile>){return run('readTranscriptFile',args)}
export async function discardTranscript(...args:Parameters<typeof svc.discardTranscript>){return run('discardTranscript',args)}
export async function regenerateTranscript(...args:Parameters<typeof svc.regenerateTranscript>){return run('regenerateTranscript',args)}
export async function setTierPrice(...args:Parameters<typeof svc.setTierPrice>){return run('setTierPrice',args)}
export async function grantAccess(...args:Parameters<typeof svc.grantAccess>){return run('grantAccess',args)}
export async function removeAccess(...args:Parameters<typeof svc.removeAccess>){return run('removeAccess',args)}
export async function listMembers(...args:Parameters<typeof svc.listMembers>){return run('listMembers',args)}
export async function inviteAssistant(...args:Parameters<typeof svc.inviteAssistant>){return run('inviteAssistant',args)}
export async function removeStaff(...args:Parameters<typeof svc.removeStaff>){return run('removeStaff',args)}
export async function listActivity(...args:Parameters<typeof svc.listActivity>){return run('listActivity',args)}
export async function getDashboardStats(...args:Parameters<typeof svc.getDashboardStats>){return run('getDashboardStats',args)}
export async function saveSiteSettings(...args:Parameters<typeof svc.saveSiteSettings>){return run('saveSiteSettings',args)}
export async function reorder(...args:Parameters<typeof svc.reorder>){return run('reorder',args)}
export async function getCourses(...args:Parameters<typeof svc.getCourses>){return run('getCourses',args)}
export async function getCourseTier(...args:Parameters<typeof svc.getCourseTier>){return run('getCourseTier',args)}
export async function getCourseModule(...args:Parameters<typeof svc.getCourseModule>){return run('getCourseModule',args)}
export async function getAudioFile(...args:Parameters<typeof svc.getAudioFile>){return run('getAudioFile',args)}
export async function deleteAudioFile(...args:Parameters<typeof svc.deleteAudioFile>){return run('deleteAudioFile',args)}
export async function listAudioFiles(...args:Parameters<typeof svc.listAudioFiles>){return run('listAudioFiles',args)}
