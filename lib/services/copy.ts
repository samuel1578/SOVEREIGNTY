import 'server-only'
import {store,result,guard,log} from './store'
import {UserError} from './errors'
import {valid} from './fields'
import {copyArgs as args} from '../schemas/copy'
import {COPY,copyEntry,copyKeys,copyPublishError,copyValueError,editableKeys,isCopyKey,type CopyKey,type CopyKind,type CopyMap,type CopyPage,type EditablePage} from '../copy'
import {mocksOn} from '../runtime-target'
import * as backend from '../backend/copy'

// PLAN.md Sprint 5.5b (D39) — site copy: drafts by staff, publishing by the owner, page by page. With mocks off every
// write goes through the signed-in user's client to the functions of migration 0006, which check the role again (D37).
// With mocks on, store.copy plays the part of public.site_copy. The editor screens arrive in Sprint 5.7a.

const LIVE={live:true}
const live=()=>!mocksOn()
const MISSING='Nothing here yet.'
const NOT_VALID='Some of this text can’t be saved. Check the highlighted parts and try again.'
const REQUIRED='Some required text is empty. Fill it in before publishing.'

/** One editable key as the editor sees it. `version` is the row's updated_at as the database sent it (absent: no row). */
export type CopyDraft={
  key:CopyKey;label:string;section:string;kind:CopyKind;maxLength:number;required:boolean
  defaultValue:string;draft:string|null;published:string|null;changed:boolean;version?:string
}
type Row={draft:string|null;published:string|null;version:string}

async function rows(page:EditablePage):Promise<Map<string,Row>>{
  if(live())return new Map((await backend.loadDrafts(page)).map(r=>[r.key,{draft:r.draft_value,published:r.published_value,version:r.updated_at}]))
  return new Map(Object.entries(store.copy).filter(([,r])=>r.page===page).map(([k,r])=>[k,{draft:r.draft,published:r.published,version:r.version}]))
}

/** Published edits of one page, for the cached public read (lib/services/public.ts getPageCopy). No request context. */
export async function publishedCopy(page:CopyPage):Promise<CopyMap>{
  const out:CopyMap={}
  const found=live()
    ?(await backend.loadPublished(page)).map(r=>[r.key,r.published_value] as const)
    :Object.entries(store.copy).filter(([,r])=>r.page===page).map(([k,r])=>[k,r.published] as const)
  // Only keys the registry still has, on this page and editable: a stray row can't change other text.
  for(const [k,v] of found)if(v!==null&&isCopyKey(k)&&COPY[k].page===page&&copyEntry(k).editable!==false)out[k]=v
  return out
}

/** Staff: every editable key of a page with its draft, read outside the cache with the caller's own session (D39 §3). */
export const getDraftCopy=(page:string)=>result(async():Promise<CopyDraft[]>=>{
  guard()
  const [p]=valid(args.getDraftCopy,[page]) as [EditablePage]
  const stored=await rows(p)
  return editableKeys(p).map(k=>{
    const e=copyEntry(k),r=stored.get(k)
    return {key:k,label:e.label,section:e.section,kind:e.kind,maxLength:e.maxLength,required:e.required===true,defaultValue:e.value,
      draft:r?.draft??null,published:r?.published??null,changed:!!r&&r.draft!==r.published,...(r&&{version:r.version})}
  })
},LIVE)

let seq=0
/** Staff: saves a draft. `version` is what the editor loaded (absent when the key had no row); a draft that changed since
 *  is refused with `code: 'conflict'`. `value` null means "back to the code default". Returns the new version. */
export const saveCopyDraft=(key:string,value:string|null,version?:string)=>result(async():Promise<string>=>{
  guard()
  const [k,v,ver]=valid(args.saveCopyDraft,[key,value,version])
  if(!isCopyKey(k)||copyEntry(k).editable===false)throw new UserError(MISSING)
  const why=copyValueError(k,v)
  if(why)throw new UserError(NOT_VALID,{[k]:why})
  const page=copyEntry(k).page
  if(live())return backend.saveDraft(k,page,v,ver)
  const row=store.copy[k]
  if((row?.version)!==ver)throw new UserError(backend.STALE_COPY,undefined,'conflict')
  const next=`${new Date().toISOString()}#${++seq}`
  store.copy[k]={page,draft:v,published:row?.published??null,version:next,...(row?.publishedAt&&{publishedAt:row.publishedAt})}
  log('Save draft',copyEntry(k).label)
  return next
},LIVE)

/** Owner: publishes every changed draft of a page in one step, and returns the keys that went live. */
export const publishPage=(page:string)=>result(async():Promise<string[]>=>{
  guard(true)
  const [p]=valid(args.publishPage,[page]) as [EditablePage]
  const stored=await rows(p),empty:Record<string,string>={}
  for(const [k,r] of stored)if(isCopyKey(k)&&r.draft!==r.published){const why=copyPublishError(k,r.draft);if(why)empty[k]=why}
  if(Object.keys(empty).length)throw new UserError(REQUIRED,empty)
  if(live())return backend.publish(p)
  const now=new Date().toISOString(),done:string[]=[]
  for(const [k,r] of Object.entries(store.copy).sort(([a],[b])=>a.localeCompare(b)))if(r.page===p&&r.draft!==r.published){
    store.copyRevisions.push({id:store.copyRevisions.length+1,key:k,page:p,value:r.draft,publishedBy:'mock',publishedAt:now})
    store.copy[k]={...r,published:r.draft,publishedAt:now}
    done.push(k)
  }
  if(done.length)log('published',`${done.length} text change${done.length===1?'':'s'}`)
  return done
},LIVE)

/** Staff: throws away a page's unpublished drafts. Returns the keys reset. */
export const discardPage=(page:string)=>result(async():Promise<string[]>=>{
  guard()
  const [p]=valid(args.discardPage,[page]) as [EditablePage]
  if(live())return backend.discard(p)
  const done:string[]=[]
  for(const [k,r] of Object.entries(store.copy))if(r.page===p&&r.draft!==r.published){
    store.copy[k]={...r,draft:r.published,version:`${new Date().toISOString()}#${++seq}`}
    done.push(k)
  }
  return done.sort()
},LIVE)

/** The cache tags a publish of this page expires (D39 §3): only that page's copy. */
export const copyTags=(page:string)=>['copy:'+page]
/** Every key the registry has for a page, for tests and the 5.7a editor's page list. */
export const pageKeys=(page:CopyPage)=>copyKeys.filter(k=>COPY[k].page===page)
