import 'server-only'
import {UserError} from './errors'
import {AsyncLocalStorage} from 'node:async_hooks'
import * as mocks from '../mocks/catalog'
import {pages} from '../editorial'
import {copy} from '../copy'
import type {ActivityEntry,ContactMessage,Result,LessonProgress,CoachingSettings,Identity,MemberProfile} from '../types'
import {REVIEW} from '../config'
import {mocksOn,reviewOn} from '../runtime-target'
import {parseIdentity} from '../identity'
import {logError} from '../log'
import type {ImageSlotValue,MediaAsset,SlotHistoryEntry} from '../media-types'
export type {Identity}

// ---------------------------------------------------------------------------
// Request context (D6). Server actions and route handlers run their service calls inside
// `runWith(ctx, …)`; services read identity/MFA from here instead of the browser.
// Public cached reads have no context and therefore always act as a Visitor (D7).
// ---------------------------------------------------------------------------
export type CookieWrite={name:string;value:string;maxAge?:number}
/** `ip` is the caller's address as the host's proxy reports it, used only to key rate limits (lib/rate-limit.ts). */
export type RequestContext={cookies:Record<string,string>;mockError:boolean;mockUpload?:string;writes:CookieWrite[];ip?:string}
const als=new AsyncLocalStorage<RequestContext>()
export const runWith=<T,>(context:RequestContext,fn:()=>T)=>als.run(context,fn)
const ctx=()=>als.getStore()
/** `?mockUpload=stopped|processing-failed` on the calling page: simulates an image upload failure. */
export const mockUpload=()=>mocksOn()?ctx()?.mockUpload:undefined
/** The caller's address, if the request had one. No shared fallback value: callers decide what to do without one. */
export const clientIp=():string|undefined=>ctx()?.ip||undefined
/** Queue a cookie write; `withRequest` applies it to the response. Later reads in this request see it. */
export function setCookie(name:string,value:string,maxAge?:number){const c=ctx();if(!c)return;c.writes.push({name,value,maxAge});if(maxAge===0)delete c.cookies[name];else c.cookies[name]=value}

// ---------------------------------------------------------------------------
// Mock store — SAMPLE data held in server memory. `globalThis` keeps one instance across dev
// reloads and module graphs. It is shared by everyone using this server instance.
// TODO(backend): Supabase — replace the in-memory store with typed queries under RLS.
// ---------------------------------------------------------------------------
function createStore(){
  // F-12 — any object keyed by a value from the client uses no prototype, so `constructor`, `__proto__` or
  // `prototype` are ordinary missing keys instead of inherited members that corrupt the store.
  const dict=<T,>():Record<string,T>=>Object.create(null) as Record<string,T>
  return {
    purchaseHistory:Object.assign(dict<string[]>(),{member:['[TIER 1 NAME] · £[amount] · [date]']}),
    audio:mocks.audio.map(a=>({...a})),
    categories:mocks.categories.map(c=>({...c})),
    // D4 — review-only sample price; production keeps null.
    tiers:mocks.tiers.map(t=>({...t,pricePence:REVIEW?mocks.reviewPrices[t.id]??t.pricePence:t.pricePence})),
    modules:mocks.modules.map(m=>({...m})),
    lessons:mocks.lessons.map(l=>({...l})),
    people:mocks.people.map(p=>({...p})) as MemberProfile[],
    /** Mock sign-ups waiting for email confirmation, keyed by single-use token (F-12 — a Map, never a plain object). */
    pending:new Map<string,MemberProfile>(),
    access:Object.assign(dict<string[]>(),{member:['tier-1'],empty:[] as string[]}),
    progress:Object.assign(dict<number>(),{'member:l1':24}),
    completed:dict<boolean>(),
    pages:Object.assign(dict<{title:string;body:string;seoTitle:string;seoDescription:string}>(),Object.fromEntries(Object.entries(pages).map(([slug,body])=>[slug,{body,title:'',seoTitle:'',seoDescription:''}]))),
    settings:dict<string>(),
    /** D14 — SAMPLE contact-page messages (placeholders only). */
    messages:[
      {id:'m1',name:'[Visitor name]',email:'visitor@example.com',topic:'Feedback on the site or content',message:'[Sample message — the text a visitor writes on the contact page appears here.]',status:'new',createdAt:'2026-11-22T09:30:00Z'},
      {id:'m2',name:'[Member name]',email:'member@example.com',topic:'Help with a purchase or my account',message:'[Sample message — a member asking for help with their account.]',status:'read',createdAt:'2026-11-20T16:05:00Z'},
    ] as ContactMessage[],
    activity:([['[Owner name]','published','[Audio title]'],['[Assistant name]','Save draft','[Lesson title]'],['[Owner name]','approved a transcript','[Audio title]'],['[Assistant name]','Saved','Coaching settings'],['[Owner name]','Saved','[TIER 1 NAME]']].map(([actorName,action,target],i)=>({id:`sample-${i}`,actorName,action,target,createdAt:`2026-11-19T0${8-i}:00:00Z`}))) as ActivityEntry[],
    /** PLAN.md Sprint 4.1 — uploaded images, the slots they fill and each slot's earlier images. */
    media:{
      assets:[] as MediaAsset[],
      uploads:dict<{slotKey:string;expiresAt:string;used:boolean;bytes?:ArrayBuffer}>(),
      slots:dict<ImageSlotValue>(),
      history:dict<Omit<SlotHistoryEntry,'src'|'originalName'>[]>(),
    },
    coaching:{calLink:'',introMd:copy('coaching.intro'),sessionLength:'[SESSION LENGTH]',pricePence:null,location:'[ONLINE VIDEO CALL / OTHER — client to confirm]',cancellationPolicy:'[CANCELLATION POLICY — client to confirm]'} as CoachingSettings,
  }
}
export type Store=ReturnType<typeof createStore>
const g=globalThis as unknown as {__rtsStore?:Store}
export const store:Store=g.__rtsStore??=createStore()
/** Review-price flag for a tier (D4) — drives the visible "Review price" badge. */
export const isSamplePrice=(tierId:string,pricePence:number|null)=>REVIEW&&pricePence!==null&&mocks.reviewPrices[tierId]===pricePence

// TODO(backend): Supabase Auth — resolve identity from the verified session, not a review cookie.
export function identity():Identity{if(!reviewOn())return 'visitor';return parseIdentity(ctx()?.cookies['rts-review'])}
export const session=()=>store.people.find(p=>p.id===identity())||null
export const staff=()=>['owner','assistant'].includes(identity())
// TODO(backend): Supabase Auth — require aal2 from the session's assurance level.
export const secure=()=>staff()&&ctx()?.cookies['rts-mfa']===identity()
export const mfaEnrolled=()=>reviewOn()&&ctx()?.cookies[`rts-enrolled-${identity()}`]==='1'
export const isOwner=()=>secure()&&identity()==='owner'
export function guard(owner=false){if(!secure()||(owner&&identity()!=='owner'))throw new UserError('This area is for the Reset to Sovereignty team only.')}
export function log(action:string,target:string){store.activity.unshift({id:crypto.randomUUID(),actorName:session()?.name||'',action,target,createdAt:new Date().toISOString()})}
/** Runs a service body and turns its outcome into a `Result`. F-08 — async bodies are awaited, so an async refusal is
 *  `ok:false`. Only a `UserError` reaches the browser; anything else is logged with a reference and shown as that.
 *  With mocks off a body runs only if it is `live` (it has a real backend path, e.g. Supabase Auth since Sprint 5.3);
 *  every other service keeps refusing until its own sprint wires it. */
export async function result<T>(fn:()=>T|Promise<T>,o:{live?:boolean}={}):Promise<Result<T>>{
  const mocks=mocksOn()
  if(mocks)await new Promise(r=>setTimeout(r,320))
  try{
    if(mocks?ctx()?.mockError:!o.live)throw new UserError("We couldn't load this right now. Check your connection and try again.")
    return {ok:true,data:await fn()}
  }catch(e){
    if(e instanceof UserError)return {ok:false,error:e.message,...(e.fields&&{fieldErrors:e.fields})}
    const ref=crypto.randomUUID().slice(0,8)
    // Sprint 5.1 — no personal data in the log: class, code, scrubbed message and frames only (lib/log.ts).
    logError(ref,e)
    return {ok:false,error:`Something went wrong on our side. Please try again. (Reference ${ref})`}
  }
}
export const progressFor=(id:string):LessonProgress=>({memberId:identity(),lessonId:id,positionSeconds:store.progress[`${identity()}:${id}`]||0,completedAt:store.completed[`${identity()}:${id}`]?'2026-11-19':undefined,updatedAt:'2026-11-19'})
