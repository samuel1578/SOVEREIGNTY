'use client'
// Phase A (14 Dec 2026, D51) — "Site text": a form-based editor over the finished Sprint 5.5b copy backend (D39).
// Staff save drafts field by field; the owner publishes a page in one step, which expires only that page's cache tag.
// The visual editor (5.7a) can later reuse the same actions. Nothing here decides permissions: every action re-checks.
import {useEffect,useState} from 'react'
import useSWR from 'swr'
import Link from 'next/link'
import {ArrowLeft} from 'lucide-react'
import {getDraftCopy,saveCopyDraft,publishPage,discardPage} from '@/app/actions/copy'
import {read} from '@/lib/client'
import {EDITABLE_PAGES,copyFieldId,isEditablePage,type EditablePage} from '@/lib/copy'
import {useAdmin} from './shared'
import {Failure,Missing,SkeletonRow} from '../states'

export const PAGE_NAMES:Record<EditablePage,string>={
  global:'Every page (menu and footer)',home:'Home',philosophy:'Philosophy',about:'About',listen:'Listen',courses:'Courses',
  coaching:'Coaching',contact:'Contact','sign-in':'Sign in and sign up',privacy:'Privacy Policy',terms:'Terms',
  disclaimer:'Disclaimer',refunds:'Refunds',
}

export function SiteText({page}:{page?:string}){
  if(!page)return <div className="form-stack">
    <p className="fine">Choose a page to change its words. Your changes are saved as a draft first. The website only changes when the owner presses <b>Publish page</b>.</p>
    <ul className="text-pages">{EDITABLE_PAGES.map(p=><li key={p}><Link className="outline" href={`/admin/text/${p}`}>{PAGE_NAMES[p]}</Link></li>)}</ul>
  </div>
  if(!isEditablePage(page))return <Missing/>
  return <PageText page={page}/>
}

function PageText({page}:{page:EditablePage}){
  const {owner,run,confirm}=useAdmin()
  const {data,error,mutate}=useSWR(['site-text',page],()=>read(getDraftCopy(page)))
  // A link from a refused publish (Images) names a field by its id: once the fields exist, go to it.
  const loaded=!!data
  useEffect(()=>{
    if(!loaded||!location.hash)return
    const el=document.getElementById(decodeURIComponent(location.hash.slice(1)))
    if(el instanceof HTMLInputElement||el instanceof HTMLTextAreaElement){el.scrollIntoView?.({block:'center'});el.focus()}
  },[loaded])
  if(error)return <Failure retry={()=>void mutate()} detail={error instanceof Error?error.message:undefined}/>
  if(!data)return <SkeletonRow rows={6} cols={2}/>
  const changed=data.filter(f=>f.changed).length
  const sections=[...new Set(data.map(f=>f.section))]
  const back=<Link className="textlink" href="/admin/text"><ArrowLeft aria-hidden size={16}/> All pages</Link>
  return <div className="form-stack">
    {back}
    <h2>{PAGE_NAMES[page]}</h2>
    {!data.length&&<p className="fine">This page has no editable text yet.</p>}
    {sections.map(s=><fieldset key={s} className="text-section"><legend>{s}</legend>
      {data.filter(f=>f.section===s).map(f=><TextField key={f.key+(f.version??'')} f={f} save={async v=>{const ok=await run(()=>saveCopyDraft(f.key,v,f.version),'Draft saved. Publish the page to show it on the website.');if(ok)await mutate();return ok}}/>)}
    </fieldset>)}
    <div className="publish-bar" role="region" aria-label="Publish">
      <p>{changed?`${changed} unpublished change${changed===1?'':'s'} on this page.`:'No unpublished changes. The website shows what you see here.'}</p>
      <div className="actions">
        {changed>0&&<button type="button" className="outline" onClick={()=>confirm('Throw away every unpublished change on this page?','Discard changes',async()=>{if(await run(()=>discardPage(page),'Changes discarded.'))await mutate()})}>Discard</button>}
        {owner?changed>0&&<button type="button" className="pill" onClick={()=>confirm(`Publish ${changed} change${changed===1?'':'s'} to the live website?`,'Publish page',async()=>{if(await run(()=>publishPage(page),'Published. The website now shows the new text.'))await mutate()})}>Publish page</button>
          :changed>0&&<p className="fine">The owner publishes these changes.</p>}
      </div>
    </div>
  </div>
}

type Field=Awaited<ReturnType<typeof getDraftCopy>> extends infer R?R extends {ok:true;data:(infer F)[]}?F:never:never
function TextField({f,save}:{f:Field;save:(v:string|null)=>Promise<boolean>}){
  const current=f.draft??f.published??f.defaultValue
  const [v,setV]=useState(current),[busy,setBusy]=useState(false)
  const dirty=v!==current,long=f.kind==='longtext'||f.kind==='markdown'
  const go=async(x:string|null)=>{setBusy(true);await save(x);setBusy(false)}
  const custom=f.draft!==null||f.published!==null
  return <div className="text-field">
    <label>{f.label}{f.required&&<span className="fine"> (required)</span>}
      {long?<textarea id={copyFieldId(f.key)} rows={Math.min(12,Math.max(3,Math.ceil(v.length/80)))} maxLength={f.maxLength} value={v} onChange={e=>setV(e.target.value)}/>
        :<input id={copyFieldId(f.key)} maxLength={f.maxLength} value={v} onChange={e=>setV(e.target.value)}/>}
    </label>
    <div className="text-field-meta">
      {f.changed&&<span className="badge">Unpublished change</span>}
      {f.kind==='markdown'&&<small className="fine">**bold**, *italic* and [links](/page) work here.</small>}
      <small className="fine">{v.length} / {f.maxLength}</small>
    </div>
    <div className="actions">
      <button type="button" className="pill compact" disabled={!dirty||busy} aria-busy={busy} onClick={()=>void go(v)}>Save draft</button>
      {dirty&&<button type="button" className="textlink" onClick={()=>setV(current)}>Undo</button>}
      {custom&&!dirty&&v!==f.defaultValue&&<button type="button" className="textlink" disabled={busy} onClick={()=>void go(null)}>Back to original text</button>}
    </div>
  </div>
}
