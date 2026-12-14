'use client'
import {useState} from 'react'
import Link from 'next/link'
import {useAdmin,values,Field,MoneyField,statuses} from './shared'
import * as api from '@/app/actions/admin'
import {validateUpload,UPLOAD_ERRORS} from '@/lib/upload'
import {putFile} from '@/lib/upload-client'
import {formatDuration} from '@/lib/format'
import {Plain} from '../editorial'
import {Dialog,Missing} from '../states'
import {fileDuration,PublishBlockers} from './audio'
import {price} from '@/lib/editorial'
import type {ContentStatus,Result} from '@/lib/types'
import {useToast,SavedNote,failure} from './toast'

export function CourseAdmin({id:asked}:{id?:string}){
  const {d,run,owner,confirm}=useAdmin(),[edit,E]=useState(''),[mid,M]=useState(''),[err,setErr]=useState('')
  const toast=useToast(),[pending,setPending]=useState(false),[saved,setSaved]=useState<{id:string;at:number}|null>(null)
  /** Every save here: a toast for the result, and "Saved · just now" beside the item `id` when it worked. */
  async function save(fn:()=>Promise<Result<unknown>>,ok:string,fail:string,id:string){
    let out:Result<unknown>|undefined
    try{
      if(await run(async()=>(out=await fn()),undefined,{quiet:true})){toast({kind:'ok',text:ok});setSaved({id,at:Date.now()});return true}
    }catch{/* network: the plain fallback below */}
    toast({kind:'error',text:`${fail} ${failure(out)}`})
    return false
  }
  const note=(id:string)=>saved?.id===id?<> <SavedNote at={saved.at}/></>:null
  // The tier in the address, or the first tier (mock ids are tier-1…; database ids are UUIDs).
  const tier=d.tiers.find(t=>t.id===asked)??(asked?undefined:d.tiers[0]),id=tier?.id??''
  const mods=d.modules.filter(m=>m.tierId===id).sort((a,b)=>a.sortOrder-b.sortOrder),lesson=d.lessons.find(l=>l.id===edit)
  async function submit(form:HTMLFormElement){
    const v=values(form)
    if(edit==='module'){const k=crypto.randomUUID();if(await save(()=>api.saveModule({id:k,tierId:id,title:v.Title,description:v.Description,sortOrder:+v.Order}),'Module saved','Module not saved.',k))E('');return}
    const f=(form.elements.namedItem('file') as HTMLInputElement).files?.[0]
    if(f){const bad=validateUpload(f);if(bad){setErr(bad);return}}
    let uploadKey:string|undefined
    if(f){
      let url='',size=f.size
      // Sprint 5.8 — issue the single-use ticket, then PUT the bytes straight to R2 (never through the action).
      const issued=await run(async()=>{const r=await api.requestUpload({name:f.name,type:f.type,size:f.size});if(r.ok){uploadKey=r.data.key;url=r.data.uploadUrl;size=r.data.size}return r})
      if(!issued)return
      if(url){
        try{await putFile(url,f,p=>setErr(`Uploading… ${p}%`),size)}
        catch{setErr(UPLOAD_ERRORS.stopped);return}
        setErr('')
      }
    }
    const seconds=f?Math.round(await fileDuration(f)):undefined
    const k=lesson?.id||crypto.randomUUID()
    // D3 — status is never part of a save; owners change it with setStatus below.
    const done=await save(()=>api.saveLesson({id:k,tierId:id,moduleId:mid,title:v.Title,summary:v.Summary,...(uploadKey&&{uploadKey,durationSeconds:seconds}),...(owner&&{isPreview:v.preview==='on'}),sortOrder:lesson?.sortOrder??d.lessons.length}),'Lesson saved','Lesson not saved.',k)
    if(done&&owner&&lesson&&v.Status&&v.Status!==lesson.status)await save(()=>api.setStatus(lesson.id,v.Status as ContentStatus),`Lesson status: ${statuses[v.Status]}`,'Status not saved.',k)
    if(done)E('')
  }
  if(!tier)return d.tiers.length?<Missing/>:<p>No tiers yet.</p>
  /** PLAN.md 5.5a — owner-only tier status. Hidden for assistants; the action and the database refuse them too. */
  const tierAction=(next:ContentStatus,label:string,question:string)=>confirm(question,label,()=>save(()=>api.setTierStatus(tier.id,next),`${tier.label}: ${statuses[next]}`,`${label} failed.`,tier.id))
  return <><div className="filters" role="tablist" aria-label="Tiers">{d.tiers.map(t=><Link role="tab" aria-selected={t.id===id} className="outline" key={t.id} href={'/admin/courses/'+t.id}>{t.label}{t.status!=='published'&&<> · {statuses[t.status]}</>}</Link>)}<button onClick={()=>E('module')}>Add module</button></div>
    {owner&&<div className="filters" aria-label={tier.label+' status'}>
      {tier.status!=='published'&&<button type="button" className="outline" onClick={()=>tierAction('published','Publish tier',`Publish ${tier.label}? It appears on the website for everyone.`)}>Publish tier</button>}
      {tier.status==='published'&&<button type="button" className="outline" onClick={()=>tierAction('draft','Unpublish tier',`Unpublish ${tier.label}? It goes back to draft and disappears from the website, also for members who own it. To keep it for them, archive it instead.`)}>Unpublish tier</button>}
      {tier.status!=='archived'&&<button type="button" className="outline" onClick={()=>tierAction('archived','Archive tier',`Archive ${tier.label}? It can no longer be purchased; members who own it keep listening.`)}>Archive tier</button>}
      {note(tier.id)}
    </div>}
    {!mods.length&&<p>This tier has no lessons yet. Add a module, then your first lesson.</p>}
    {mods.map(m=><details open key={m.id} draggable onDragStart={e=>e.dataTransfer.setData('text/plain',m.id)} onDragOver={e=>e.preventDefault()} onDrop={e=>{const from=e.dataTransfer.getData('text/plain');void save(()=>api.reorder('modules',from,m.id),'Order saved','Order not saved.',from)}}><summary><Plain s={m.title}/>{m.status!=='published'&&<> <span className="badge">{statuses[m.status]}</span></>}{note(m.id)}</summary>
      {/* F-18 — lessons in a module that isn't published stay off the site, so the owner needs this control. */}
      {owner&&<button type="button" className="textlink" onClick={()=>{const next=m.status==='published'?'draft' as const:'published' as const,label=next==='published'?'Publish module':'Unpublish module';confirm(label,label,()=>save(()=>api.setStatus(m.id,next),next==='published'?'Module published':'Module unpublished',`${label} failed.`,m.id))}}>{m.status==='published'?'Unpublish module':'Publish module'}</button>}
      {d.lessons.filter(l=>l.moduleId===m.id).sort((a,b)=>a.sortOrder-b.sortOrder).map(l=><div key={l.id} className="lesson-row" draggable onDragStart={e=>{e.stopPropagation();e.dataTransfer.setData('text/plain',l.id)}} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.stopPropagation();const from=e.dataTransfer.getData('text/plain');void save(()=>api.reorder('lessons',from,l.id),'Order saved','Order not saved.',from)}}><button className="textlink" onClick={()=>{M(m.id);E(l.id);setErr('')}}><Plain s={l.title}/></button><small>{formatDuration(l.durationSeconds)} · {l.isPreview?'Free preview':'Members only'} · {statuses[l.status]}</small>{note(l.id)}</div>)}
      <button className="outline" onClick={()=>{M(m.id);E('lesson');setErr('')}}>Add lesson</button></details>)}
    <p className="fine">Drag to reorder</p>
    {edit&&<Dialog title={edit==='module'?'Add module':lesson?.title||'Add lesson'} close={()=>E('')}>
      <form className="form-stack" aria-busy={pending} onSubmit={async e=>{e.preventDefault();if(pending)return;const f=e.currentTarget;setPending(true);try{await submit(f)}finally{setPending(false)}}}>
        <Field label="Title" value={lesson?.title} required/>
        {edit==='module'?<><Field label="Description" type="area"/><Field label="Order" type="number" value={String(mods.length+1)}/></>:<>
          <Field label="Summary" type="area" value={lesson?.summary}/>
          <label>Audio file<input name="file" type="file" disabled={!owner&&lesson?.status==='published'} accept=".mp3,.m4a,audio/mpeg,audio/mp4,audio/x-m4a"/></label>
          <label><input type="checkbox" name="preview" disabled={!owner} defaultChecked={lesson?.isPreview}/> Let visitors hear this lesson for free</label>
          {lesson&&<Link href={'/admin/transcripts/'+lesson.id}>Transcript</Link>}
          {/* F-020 — Status is visible while editing; only the owner can change it. */}
          <label>Status{owner&&lesson?<select name="Status" defaultValue={lesson.status}>{(['draft','published','archived'] as const).map(s=><option key={s} value={s}>{statuses[s]}</option>)}</select>:<input readOnly value={statuses[lesson?.status||'draft']}/>}</label>
          {lesson?<PublishBlockers item={lesson}/>:<p className="fine">A lesson needs a title, audio and an approved transcript before it can be published.</p>}
        </>}
        {err&&<p role="alert">{err}</p>}
        <button className="pill" disabled={pending} aria-disabled={pending}>{pending?'Saving…':'Save draft'}</button>
      </form>
      {lesson&&owner&&lesson.status!=='published'&&<button className="outline" disabled={pending} onClick={()=>{E('');confirm('Publish','Publish',()=>save(()=>api.setStatus(lesson.id,'published'),'Lesson published','Publish failed.',lesson.id))}}>Publish</button>}
    </Dialog>}</>
}

export function TierAdmin(){
  const {d,run,confirm}=useAdmin()
  return <><p>Tier 1 uses the brown theme, Tier 2 white, Tier 3 blue.</p>{d.tiers.map(t=><section key={t.id} className="panel"><div data-tier={t.theme} className="swatch"><h3>{t.label}</h3></div>
    <form className="form-stack" onSubmit={e=>{e.preventDefault();const v=values(e.currentTarget),p=v['Price (GBP)']?Math.round(Number(v['Price (GBP)'])*100):null;const save=()=>run(()=>api.setTierPrice(t.id,p,{name:v.Name,tagline:v['One-line description'],descriptionMd:v['Full description']}));if(p!==t.pricePence)confirm(`Change the price of ${t.label} to ${price(p)}? This applies to new purchases only. Existing members keep their access.`,'Save',save);else void save()}}>
      <Field label="Name" value={t.name} required/><Field label="One-line description" value={t.tagline}/><Field label="Full description" value={t.descriptionMd} type="area"/>
      <MoneyField label="Price (GBP)" value={t.pricePence===null?'':String(t.pricePence/100)}/>
      <button className="pill">Save</button>
    </form></section>)}<p>Set a price and publish at least one lesson before this tier can go live.</p></>
}
