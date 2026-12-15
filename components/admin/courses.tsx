'use client'
import {useEffect,useRef,useState,type ReactNode} from 'react'
import Link from 'next/link'
import useSWR from 'swr'
import useSWRInfinite from 'swr/infinite'
import {ArrowDown,ArrowUp,GripVertical,Music,Plus} from 'lucide-react'
import {useAdmin,values,Field,MoneyField,statuses} from './shared'
import * as api from '@/app/actions/admin'
import {read} from '@/lib/client'
import {validateUpload,UPLOAD_ERRORS} from '@/lib/upload'
import {putFile} from '@/lib/upload-client'
import {clock} from '@/lib/format'
import {price} from '@/lib/editorial'
import {fileSize,hasAudio,lessonLine,moduleFlags,needsAttention,transcriptText,usedIn,type AudioFile,type CourseLesson,type Flag} from '@/lib/course-admin'
import {Plain} from '../editorial'
import {Dialog,Failure,SkeletonCard,SkeletonRow} from '../states'
import {fileDuration,PublishBlockers} from './audio'
import type {ContentStatus,CourseModule,Lesson,Result,Tier} from '@/lib/types'
import {useToast,SavedNote,failure} from './toast'

// D54 — Courses in three screens, each reading only what it shows: the tiers (/admin/courses), one tier's modules
// (/admin/courses/<tier>) and one module's lessons with the lesson editor (/admin/courses/<tier>/<module>).
// Every save gives a toast, "Saved · just now" beside what it saved, and the screen's "All changes saved" line.
// Owner-only controls are hidden for assistants; the actions and the database refuse them anyway (D3, guard_content).

export function Courses({tier,module}:{tier?:string;module?:string}){
  if(tier&&module)return <ModuleScreen tierId={tier} moduleId={module}/>
  if(tier)return <TierScreen tierId={tier}/>
  return <Overview/>
}

const MISSING_TEXT='Nothing here yet.'
/** The loading, missing and failed states every screen shares. */
function Loaded<T>({data,error,retry,loading,children}:{data:T|undefined;error:unknown;retry:()=>void;loading:ReactNode;children:(d:T)=>ReactNode}){
  if(error instanceof Error&&error.message===MISSING_TEXT&&!data)return <div className="empty-state"><p>This isn&apos;t here any more. It may have been moved or deleted.</p><Link className="outline" href="/admin/courses">Back to Courses</Link></div>
  if(error&&!data)return <Failure retry={retry} detail={error instanceof Error?error.message:undefined}/>
  if(!data)return <>{loading}</>
  return <>{children(data)}</>
}

/** One save: a toast for the result, the item's "Saved · just now" and the screen's save line. */
function useSave(){
  const {run}=useAdmin(),toast=useToast()
  const [saved,setSaved]=useState<{id:string;at:number}|null>(null),[busy,setBusy]=useState(0),[failed,setFailed]=useState(false)
  async function save(fn:()=>Promise<Result<unknown>>,ok:string,fail:string,id:string){
    let out:Result<unknown>|undefined,done=false
    setBusy(n=>n+1)
    try{done=await run(async()=>(out=await fn()),undefined,{quiet:true})}
    catch{/* network: the plain fallback below */}
    finally{setBusy(n=>n-1)}
    if(done){toast({kind:'ok',text:ok});setSaved({id,at:Date.now()});setFailed(false);return true}
    toast({kind:'error',text:`${fail} ${failure(out)}`});setFailed(true)
    return false
  }
  const note=(id:string)=>saved?.id===id?<> <SavedNote at={saved.at}/></>:null
  const line=<p className="status save-line" role="status">{busy?'Saving…':failed?'Your last change wasn’t saved.':'All changes saved'}</p>
  return {save,note,line,busy:busy>0}
}

function Crumbs({items}:{items:{href?:string;label:string}[]}){
  return <nav aria-label="Breadcrumb" className="crumbs"><ol>{items.map((x,i)=><li key={i}>{x.href?<Link href={x.href}><Plain s={x.label}/></Link>:<span aria-current="page"><Plain s={x.label}/></span>}</li>)}</ol></nav>
}
const Badge=({status}:{status:ContentStatus})=><span className={'badge status-'+status}>{statuses[status]}</span>
const Flags=({flags}:{flags:Flag[]})=><ul className="flags" aria-label="Status">{flags.map(f=><li key={f.kind} className={'flag flag-'+f.kind}>{f.text}</li>)}</ul>

// ---------- /admin/courses ----------------------------------------------------------------------------------------------
function Overview(){
  const {data,error,mutate}=useSWR(['course-overview'],()=>read(api.getCourses()))
  return <Loaded data={data} error={error} retry={()=>void mutate()} loading={<SkeletonCard count={3} tier/>}>{d=>!d.tiers.length
    ?<div className="empty-state"><p>No tiers yet.</p></div>
    :<><p className="fine">Choose a tier to manage its modules and lessons. Names, descriptions and prices are also in <Link href="/admin/tiers">Tiers &amp; prices</Link>.</p>
      <ul className="course-tiers">{d.tiers.map(t=>{
        const lessons=d.lessons.filter(l=>l.tierId===t.id),modules=d.modules.filter(m=>m.tierId===t.id).length,attention=needsAttention(lessons)
        return <li key={t.id} className="panel course-tier">
          <div className="swatch" data-tier={t.theme}><h2>{t.label}</h2><Badge status={t.status}/></div>
          <p className="course-tier-name"><Plain s={t.name}/></p>
          <dl className="course-stats">
            <div><dt>Price</dt><dd>{t.pricePence===null?'Not set':price(t.pricePence)}</dd></div>
            <div><dt>Modules</dt><dd>{modules}</dd></div>
            <div><dt>Lessons</dt><dd>{lessons.length}</dd></div>
          </dl>
          <p className={'attention'+(attention?' attention-some':'')}>{attention?`${attention} ${attention===1?'lesson needs':'lessons need'} attention`:'Nothing needs attention'}</p>
          <Link className="pill" href={'/admin/courses/'+t.id}>Open {t.label}</Link>
        </li>})}</ul></>}</Loaded>
}

// ---------- /admin/courses/[tier] --------------------------------------------------------------------------------------
function TierScreen({tierId}:{tierId:string}){
  const {data,error,mutate}=useSWR(['course-tier',tierId],()=>read(api.getCourseTier(tierId)))
  return <Loaded data={data} error={error} retry={()=>void mutate()} loading={<SkeletonRow rows={5}/>}>{d=><TierBody tier={d.tier} modules={[...d.modules].sort((a,b)=>a.sortOrder-b.sortOrder)} lessons={d.lessons}/>}</Loaded>
}

function TierBody({tier,modules,lessons}:{tier:Tier;modules:CourseModule[];lessons:CourseLesson[]}){
  const {owner,confirm}=useAdmin(),{save,note,line}=useSave()
  const [adding,setAdding]=useState(false),[pending,setPending]=useState(false),[focus,setFocus]=useState<string|null>(null)
  const list=useRef<HTMLOListElement>(null)
  // Keep keyboard focus on the button that moved a module, at its new place.
  useEffect(()=>{if(!focus)return;const b=list.current?.querySelector<HTMLButtonElement>(`[data-focus="${focus}"]:not(:disabled)`)??list.current?.querySelector<HTMLButtonElement>(`[data-focus^="${focus.split(':')[0]}:"]:not(:disabled)`);b?.focus()},[focus,modules])
  const move=(m:CourseModule,to:CourseModule,dir:'up'|'down')=>{setFocus(`${m.id}:${dir}`);void save(()=>api.reorder('modules',m.id,to.id),'Order saved','Order not saved.',m.id)}
  const tierAction=(next:ContentStatus,label:string,question:string)=>confirm(question,label,()=>save(()=>api.setTierStatus(tier.id,next),`${tier.label}: ${statuses[next]}`,`${label} failed.`,tier.id))
  async function addModule(form:HTMLFormElement){
    const v=values(form),id=crypto.randomUUID()
    if(await save(()=>api.saveModule({id,tierId:tier.id,title:v.Title,description:v.Description,sortOrder:modules.length?Math.max(...modules.map(m=>m.sortOrder))+1:1}),'Module saved','Module not saved.',id))setAdding(false)
  }
  function savePrice(form:HTMLFormElement){
    const raw=values(form)['Price (GBP)'],pence=raw?Math.round(Number(raw)*100):null
    if(pence===tier.pricePence)return
    confirm(`Change the price of ${tier.label} to ${pence===null?'no price':price(pence)}? This applies to new purchases only. Existing members keep their access.`,'Save price',
      ()=>save(()=>api.setTierPrice(tier.id,pence),'Price saved','Price not saved.',tier.id+':price'))
  }
  return <>
    <Crumbs items={[{href:'/admin/courses',label:'Courses'},{label:tier.label}]}/>
    <div className="course-head"><h2><Plain s={tier.name}/></h2><Badge status={tier.status}/>{note(tier.id)}</div>
    {line}
    {owner&&<section className="panel tier-controls" aria-labelledby="tier-controls">
      <h3 id="tier-controls">Status and price</h3>
      <div className="filters" role="group" aria-label={tier.label+' status'}>
        {tier.status!=='published'&&<button type="button" className="outline" onClick={()=>tierAction('published','Publish tier',`Publish ${tier.label}? It appears on the website for everyone.`)}>Publish tier</button>}
        {tier.status==='published'&&<button type="button" className="outline" onClick={()=>tierAction('draft','Unpublish tier',`Unpublish ${tier.label}? It goes back to draft and disappears from the website, also for members who own it. To keep it for them, archive it instead.`)}>Unpublish tier</button>}
        {tier.status!=='archived'&&<button type="button" className="outline" onClick={()=>tierAction('archived','Archive tier',`Archive ${tier.label}? It can no longer be purchased; members who own it keep listening.`)}>Archive tier</button>}
      </div>
      <form className="price-form" onSubmit={e=>{e.preventDefault();savePrice(e.currentTarget)}}>
        <MoneyField label="Price (GBP)" value={tier.pricePence===null?'':String(tier.pricePence/100)}/>
        <button className="outline">Save price</button>{note(tier.id+':price')}
      </form>
      <p className="fine">A tier needs a price and at least one published lesson before it can go live.</p>
    </section>}
    <div className="section-head"><h3>Modules</h3><button type="button" className="pill" onClick={()=>setAdding(true)}><Plus aria-hidden size={18}/>Add module</button></div>
    {!modules.length?<div className="empty-state"><p>This tier has no modules yet. Add a module, then your first lesson.</p></div>
    :<><ol className="module-list" ref={list}>{modules.map((m,i)=>{
      const prev=modules[i-1],next=modules[i+1],ls=lessons.filter(l=>l.moduleId===m.id)
      return <li key={m.id} className="module-row" draggable onDragStart={e=>e.dataTransfer.setData('text/plain',m.id)} onDragOver={e=>e.preventDefault()}
        onDrop={e=>{e.preventDefault();const from=e.dataTransfer.getData('text/plain');if(from&&from!==m.id)void save(()=>api.reorder('modules',from,m.id),'Order saved','Order not saved.',from)}}>
        <GripVertical aria-hidden className="grip" size={20}/>
        <div className="module-main">
          <p className="module-title"><Plain s={m.title}/> <Badge status={m.status}/>{note(m.id)}</p>
          <p className="fine">{ls.length} {ls.length===1?'lesson':'lessons'}</p>
          <Flags flags={moduleFlags(m,ls)}/>
        </div>
        <div className="module-actions">
          <button type="button" className="icon-button" data-focus={`${m.id}:up`} disabled={!prev} aria-label={`Move ${m.title} up`} onClick={()=>prev&&move(m,prev,'up')}><ArrowUp aria-hidden size={18}/></button>
          <button type="button" className="icon-button" data-focus={`${m.id}:down`} disabled={!next} aria-label={`Move ${m.title} down`} onClick={()=>next&&move(m,next,'down')}><ArrowDown aria-hidden size={18}/></button>
          {/* F-18 — lessons in a module that isn't published stay off the site, so the owner needs this control. */}
          {owner&&<button type="button" className="textlink" onClick={()=>{const n=m.status==='published'?'draft' as const:'published' as const,label=n==='published'?'Publish module':'Unpublish module';confirm(label,label,()=>save(()=>api.setStatus(m.id,n),n==='published'?'Module published':'Module unpublished',`${label} failed.`,m.id))}}>{m.status==='published'?'Unpublish module':'Publish module'}</button>}
          <Link className="outline compact" href={`/admin/courses/${tier.id}/${m.id}`} aria-label={`Open module ${m.title}`}>Open module</Link>
        </div>
      </li>})}</ol>
      <p className="fine">Drag a module, or use the arrows, to change the order.</p></>}
    {adding&&<FormDialog title="Add module" submitLabel="Save module" close={()=>setAdding(false)} pending={pending} setPending={setPending} submit={addModule}>
      <Field label="Title" required/><Field label="Description" type="area"/>
    </FormDialog>}
  </>
}

/** A dialog with one form whose submit button is disabled and says "Saving…" while the save runs. */
function FormDialog({title,submitLabel,close,pending,setPending,submit,children}:{title:string;submitLabel:string;close:()=>void;pending:boolean;setPending:(b:boolean)=>void;submit:(f:HTMLFormElement)=>Promise<void>;children:ReactNode}){
  return <Dialog title={title} close={close}>
    <form className="form-stack" aria-busy={pending} onSubmit={async e=>{e.preventDefault();if(pending)return;const f=e.currentTarget;setPending(true);try{await submit(f)}finally{setPending(false)}}}>
      {children}
      <button className="pill" disabled={pending} aria-disabled={pending}>{pending?'Saving…':submitLabel}</button>
    </form>
  </Dialog>
}

// ---------- /admin/courses/[tier]/[module] -----------------------------------------------------------------------------
function ModuleScreen({tierId,moduleId}:{tierId:string;moduleId:string}){
  const {data,error,mutate}=useSWR(['course-module',moduleId],()=>read(api.getCourseModule(moduleId)))
  return <Loaded data={data} error={error} retry={()=>void mutate()} loading={<div className="course-editor"><SkeletonRow rows={4} cols={1}/><SkeletonRow rows={6} cols={2}/></div>}>{d=>
    d.tier.id!==tierId?<div className="empty-state"><p>This module belongs to another tier.</p><Link className="outline" href={`/admin/courses/${d.tier.id}/${d.module.id}`}>Open it there</Link></div>
    :<ModuleBody tier={d.tier} module={d.module} lessons={d.lessons} files={d.files}/>}</Loaded>
}

const NEW='new'
function ModuleBody({tier,module:m,lessons,files}:{tier:Tier;module:CourseModule;lessons:Lesson[];files:AudioFile[]}){
  const {owner,confirm}=useAdmin(),saving=useSave(),{save,note,line}=saving
  const [chosen,choose]=useState<string>(()=>lessons[0]?.id??NEW),[editing,setEditing]=useState(false),[pending,setPending]=useState(false)
  const lesson=lessons.find(l=>l.id===chosen),heading=useRef<HTMLHeadingElement>(null)
  const pick=(id:string)=>{choose(id);requestAnimationFrame(()=>heading.current?.focus())}
  async function saveModule(form:HTMLFormElement){
    const v=values(form)
    if(await save(()=>api.saveModule({id:m.id,tierId:tier.id,title:v.Title,description:v.Description,sortOrder:m.sortOrder}),'Module saved','Module not saved.',m.id))setEditing(false)
  }
  const moveLesson=(l:Lesson,to:Lesson)=>void save(()=>api.reorder('lessons',l.id,to.id),'Order saved','Order not saved.',l.id)
  return <>
    <Crumbs items={[{href:'/admin/courses',label:'Courses'},{href:'/admin/courses/'+tier.id,label:tier.label},{label:m.title}]}/>
    <div className="course-head"><h2><Plain s={m.title}/></h2><Badge status={m.status}/>{note(m.id)}
      <button type="button" className="textlink" onClick={()=>setEditing(true)}>Edit module</button>
      {owner&&<button type="button" className="textlink" onClick={()=>{const n=m.status==='published'?'draft' as const:'published' as const,label=n==='published'?'Publish module':'Unpublish module';confirm(label,label,()=>save(()=>api.setStatus(m.id,n),n==='published'?'Module published':'Module unpublished',`${label} failed.`,m.id))}}>{m.status==='published'?'Unpublish module':'Publish module'}</button>}
    </div>
    {line}
    <div className="course-editor">
      <section className="lesson-pane" aria-labelledby="lessons-heading">
        <div className="section-head"><h3 id="lessons-heading">Lessons</h3><button type="button" className="outline compact" onClick={()=>pick(NEW)}><Plus aria-hidden size={16}/>Add lesson</button></div>
        {!lessons.length&&chosen!==NEW&&<div className="empty-state"><p>This module has no lessons yet.</p></div>}
        {!!lessons.length&&<ol className="lesson-list">{lessons.map((l,i)=><li key={l.id} draggable onDragStart={e=>e.dataTransfer.setData('text/plain',l.id)} onDragOver={e=>e.preventDefault()}
          onDrop={e=>{e.preventDefault();const from=e.dataTransfer.getData('text/plain');if(from&&from!==l.id)void save(()=>api.reorder('lessons',from,l.id),'Order saved','Order not saved.',from)}}>
          <button type="button" className="lesson-pick" aria-current={l.id===chosen?'true':undefined} onClick={()=>pick(l.id)}>
            <span className="lesson-pick-title"><Plain s={l.title||'Untitled lesson'}/> <Badge status={l.status}/></span>
            <small className={hasAudio(l)?undefined:'needs'}>{lessonLine(l)}</small>
          </button>
          {note(l.id)}
          <span className="lesson-move">
            <button type="button" className="icon-button" disabled={!i} aria-label={`Move ${l.title} up`} onClick={()=>i&&moveLesson(l,lessons[i-1])}><ArrowUp aria-hidden size={16}/></button>
            <button type="button" className="icon-button" disabled={i===lessons.length-1} aria-label={`Move ${l.title} down`} onClick={()=>i<lessons.length-1&&moveLesson(l,lessons[i+1])}><ArrowDown aria-hidden size={16}/></button>
          </span>
        </li>)}</ol>}
      </section>
      <section className="lesson-pane editor-pane" aria-labelledby="editor-heading">
        <h3 id="editor-heading" tabIndex={-1} ref={heading}>{lesson?<Plain s={lesson.title||'Untitled lesson'}/>:'New lesson'}</h3>
        {lesson||chosen===NEW
          ?<LessonEditor key={chosen} lesson={lesson} tier={tier} module={m} files={files} order={lessons.length} saving={saving} saved={id=>choose(id)}/>
          :<p>Choose a lesson to edit it.</p>}
      </section>
    </div>
    {editing&&<FormDialog title="Edit module" submitLabel="Save module" close={()=>setEditing(false)} pending={pending} setPending={setPending} submit={saveModule}>
      <Field label="Title" value={m.title} required/><Field label="Description" type="area" value={m.description}/>
    </FormDialog>}
  </>
}

/** What the next save does to the lesson's audio. */
type Choice={kind:'file';file:AudioFile}|{kind:'upload';key:string;name:string;seconds?:number}|{kind:'remove'}
const ACCEPT='.mp3,.m4a,audio/mpeg,audio/mp4,audio/x-m4a'

function LessonEditor({lesson,tier,module:m,files,order,saving,saved}:{lesson?:Lesson;tier:Tier;module:CourseModule;files:AudioFile[];order:number;saving:ReturnType<typeof useSave>;saved:(id:string)=>void}){
  const {owner,run,confirm}=useAdmin(),{save,note}=saving
  const [choice,setChoice]=useState<Choice|null>(null),[picking,setPicking]=useState(false),[uploading,setUploading]=useState(''),[problem,setProblem]=useState(''),[pending,setPending]=useState(false)
  const input=useRef<HTMLInputElement>(null)
  // D54 — changing the file of a live lesson is the owner's (guard_content); an assistant sees why the buttons are off.
  const locked=!owner&&lesson?.status==='published'
  const current=lesson?.audioFileId?files.find(f=>f.id===lesson.audioFileId)??{id:lesson.audioFileId,name:'Audio file',mime:null,bytes:null,durationSeconds:lesson.durationSeconds,uploadedBy:null,createdAt:'',usedIn:[]}:undefined
  const shown=choice?.kind==='file'?choice.file:choice?.kind==='upload'?{name:choice.name,durationSeconds:choice.seconds??0,bytes:null}:choice?.kind==='remove'?undefined:current
  async function upload(f?:File){
    if(!f)return
    const bad=validateUpload(f);if(bad){setProblem(bad);return}
    setProblem('');setUploading('Uploading… 0%')
    let key='',url='',size=f.size
    // Sprint 5.8 — a single-use ticket, then the bytes go straight to R2 (never through the action). The save claims it.
    const ok=await run(async()=>{const r=await api.requestUpload({name:f.name,type:f.type,size:f.size});if(r.ok){key=r.data.key;url=r.data.uploadUrl;size=r.data.size}else setProblem(r.error);return r},undefined,{quiet:true})
    if(!ok){setUploading('');return}
    if(url){
      try{await putFile(url,f,p=>setUploading(`Uploading… ${p}%`),size)}
      catch{setUploading('');setProblem(UPLOAD_ERRORS.stopped);return}
    }
    // Live: the server measures the stored file; only the mock takes the browser's duration.
    const seconds=url?undefined:Math.round(await fileDuration(f))
    setUploading('');setChoice({kind:'upload',key,name:f.name,seconds})
  }
  async function submit(form:HTMLFormElement){
    const v=values(form),id=lesson?.id??crypto.randomUUID()
    const audio=choice?.kind==='file'?{audioFileId:choice.file.id}:choice?.kind==='upload'?{uploadKey:choice.key,...(choice.seconds!==undefined&&{durationSeconds:choice.seconds})}:choice?.kind==='remove'?{audioFileId:null}:{}
    // D3 — status is never part of a save; the owner publishes with setStatus below.
    const done=await save(()=>api.saveLesson({id,tierId:tier.id,moduleId:m.id,title:v.Title,summary:v.Description,sortOrder:lesson?.sortOrder??order,...audio,...(owner&&{isPreview:v.preview==='on'})}),'Lesson saved','Lesson not saved.',id)
    if(done){setChoice(null);saved(id)}
  }
  return <form className="form-stack lesson-form" aria-busy={pending} onSubmit={async e=>{e.preventDefault();if(pending||uploading)return;const f=e.currentTarget;setPending(true);try{await submit(f)}finally{setPending(false)}}}>
    <Field label="Title" value={lesson?.title} required/>
    <label>Description<textarea name="Description" defaultValue={lesson?.summary}/></label>
    <section className="panel audio-card" aria-labelledby="audio-heading">
      <h4 id="audio-heading">Lesson audio</h4>
      {shown?<div className="audio-file"><Music aria-hidden size={22}/><div><b><Plain s={shown.name}/></b><small>{[shown.durationSeconds?clock(shown.durationSeconds):'',fileSize(shown.bytes)].filter(Boolean).join(' · ')||'Length shown after saving'}</small>
          {choice&&<small className="pending-change">Not saved yet — Save lesson to use it.</small>}</div></div>
        :<div className="audio-empty"><p>No audio yet.</p><p className="fine">{choice?.kind==='remove'?'The audio comes off when you save the lesson.':'Choose a file that is already uploaded, or upload a new one.'}</p></div>}
      {locked?<p className="fine">Only the owner can change the audio of a live lesson.</p>
        :<div className="filters">
          <button type="button" className="outline compact" disabled={!!uploading} onClick={()=>setPicking(true)}>Choose from library</button>
          <button type="button" className="outline compact" disabled={!!uploading} onClick={()=>input.current?.click()}>Upload new</button>
          {(shown||choice)&&<button type="button" className="textlink" disabled={!!uploading} onClick={()=>setChoice(shown?{kind:'remove'}:null)}>{shown?'Remove audio':'Undo'}</button>}
          <input ref={input} type="file" hidden accept={ACCEPT} aria-hidden tabIndex={-1} onChange={e=>{void upload(e.target.files?.[0]);e.target.value=''}}/>
        </div>}
      {uploading&&<p className="fine" role="status">{uploading}</p>}
      {problem&&<p role="alert">{problem}</p>}
    </section>
    <p className="transcript-line">{lesson?<>{transcriptText(lesson.transcriptStatus)} · <Link href={'/admin/transcripts/'+lesson.id}>Open in Transcripts</Link></>:'Save the lesson, then add its transcript in Transcripts.'}</p>
    {owner?<label className="check"><input type="checkbox" name="preview" defaultChecked={lesson?.isPreview}/> Free preview: let visitors hear this lesson for free</label>
      :<p className="fine">Free preview: {lesson?.isPreview?'yes':'no'}. Only the owner can change this.</p>}
    {lesson&&lesson.status!=='published'&&<PublishBlockers item={lesson}/>}
    <div className="form-actions">
      <button className="pill" disabled={pending||!!uploading} aria-disabled={pending||!!uploading}>{pending?'Saving…':'Save lesson'}</button>
      {lesson&&note(lesson.id)}
      {owner&&lesson&&<button type="button" className="outline" disabled={pending} onClick={()=>{const n=lesson.status==='published'?'draft' as const:'published' as const,label=n==='published'?'Publish lesson':'Unpublish lesson';confirm(label,label,()=>save(()=>api.setStatus(lesson.id,n),n==='published'?'Lesson published':'Lesson unpublished',`${label} failed.`,lesson.id))}}>{lesson.status==='published'?'Unpublish lesson':'Publish lesson'}</button>}
    </div>
    {picking&&<AudioPicker current={choice?.kind==='file'?choice.file.id:lesson?.audioFileId} close={()=>setPicking(false)} use={f=>{setChoice(f.id===lesson?.audioFileId?null:{kind:'file',file:f});setPicking(false)}} uploadNew={()=>{setPicking(false);input.current?.click()}}/>}
  </form>
}

// ---------- The audio picker -------------------------------------------------------------------------------------------
/** D54 — every uploaded file, newest first, searched on the server; each says where it is used. */
export function AudioPicker({current,close,use,uploadNew}:{current?:string;close:()=>void;use:(f:AudioFile)=>void;uploadNew:()=>void}){
  const [q,setQ]=useState(''),[search,setSearch]=useState('')
  useEffect(()=>{const t=setTimeout(()=>setSearch(q.trim()),300);return()=>clearTimeout(t)},[q])
  const getKey=(i:number,prev:{next:string|null}|null)=>prev&&!prev.next?null:['audio-files',search,i===0?null:prev!.next] as const
  const {data,error,size,setSize,mutate,isValidating}=useSWRInfinite(getKey,([,s,cursor])=>read(api.listAudioFiles({...(s&&{search:s}),...(cursor&&{cursor})})),{revalidateFirstPage:false,revalidateOnFocus:false})
  const files=(data??[]).flatMap(p=>p.files),more=!!data?.[data.length-1]?.next,loadingMore=!!data&&size>data.length&&!error
  const date=(s:string)=>s?new Date(s).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}):''
  return <Dialog title="Choose audio" close={close}>
    <div className="picker">
      <label>Search audio files<input type="search" value={q} onChange={e=>setQ(e.target.value)} placeholder="File name or lesson title"/></label>
      {!data&&error?<Failure retry={()=>void mutate()} detail={error instanceof Error?error.message:undefined}/>
      :!data?<SkeletonRow rows={4} cols={2}/>
      :!files.length?<div className="empty-state"><p>{search?`No audio files match “${search}”.`:'No audio files yet. Upload one to get started.'}</p></div>
      :<ul className="file-list">{files.map(f=><li key={f.id}>
        <div className="file-info"><b><Plain s={f.name}/></b>
          <small>{[clock(f.durationSeconds),fileSize(f.bytes),date(f.createdAt),f.uploadedBy?`by ${f.uploadedBy}`:''].filter(Boolean).join(' · ')}</small>
          <small>{usedIn(f)}</small></div>
        {f.id===current?<span className="badge">In use here</span>:<button type="button" className="outline compact" aria-label={`Use ${f.name}`} onClick={()=>use(f)}>Use</button>}
      </li>)}</ul>}
      {error&&!!data&&<div role="alert"><p>Couldn&apos;t load more files. {error instanceof Error?error.message:''}</p><button type="button" className="outline" onClick={()=>void mutate()}>Try again</button></div>}
      <div className="filters">
        {more&&!error&&<button type="button" className="outline" disabled={loadingMore} aria-busy={loadingMore} onClick={()=>void setSize(size+1)}>{loadingMore?'Loading…':'Load more'}</button>}
        <button type="button" className="pill" onClick={uploadNew}><Plus aria-hidden size={18}/>Upload new</button>
      </div>
      <p className="status" role="status">{isValidating&&!files.length?'Loading…':data?`${files.length} ${files.length===1?'file':'files'}${more?'':' · that’s everything'}`:''}</p>
    </div>
  </Dialog>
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
