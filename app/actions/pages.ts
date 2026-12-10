'use server'
// Gate 1 B1 — one server action per page (lib/services/pages.ts). Same pattern as the other wrappers: the service runs
// inside the request context and every part re-checks permissions itself.
import * as svc from '@/lib/services/pages'
import {withRequest} from '@/lib/services/request'

export async function learnPage(...args:Parameters<typeof svc.learnPage>){return withRequest(()=>svc.learnPage(...args))}
export async function tierPage(...args:Parameters<typeof svc.tierPage>){return withRequest(()=>svc.tierPage(...args))}
export async function tierGrid(...args:Parameters<typeof svc.tierGrid>){return withRequest(()=>svc.tierGrid(...args))}
export async function libraryPage(...args:Parameters<typeof svc.libraryPage>){return withRequest(()=>svc.libraryPage(...args))}
export async function accountPage(...args:Parameters<typeof svc.accountPage>){return withRequest(()=>svc.accountPage(...args))}
