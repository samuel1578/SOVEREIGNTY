'use client'
import {useRef,useState} from 'react'
import Link from 'next/link'
import useSWR from 'swr'
import {read} from '@/lib/client'
import {useRouter} from 'next/navigation'
import {GripVertical,Plus} from 'lucide-react'
import Image from 'next/image'
import {coverFor,focalStyle} from '@/lib/home-media'
import {useImages} from '../slot-image'
import * as api from '@/app/actions/admin'
import {canChangeLiveTranscript} from '@/lib/permissions'
import {validateUpload,UPLOAD_ERRORS} from '@/lib/upload'
import {putFile} from '@/lib/upload-client'
import {formatDuration} from '@/lib/format'
import {TRANSCRIPT_FILE_HINT,transcriptFileProblem} from '@/lib/transcript'
import {Field,Table,ts,statuses,useAdmin,values} from './shared'
import {Controls} from '../player'
import {source} from '../catalog'
import {Plain,Action} from '../editorial'
import {Missing,Dialog} from '../states'
import {AudioCard,audioFields,fileDuration,useAudioChoice,useSave} from './audio-library'
import type {AudioItem,Lesson} from '@/lib/types'

export function Upload({done}:{done:(id:string)=>void}){
  const {d}=useAdmin(),[msg,M]=useState(''),[busy,B]=useState(false),[stopped,S]=useState(false),[chosen,F]=useState<File|null>(null),[picked,C]=useState('')
  // The category the uploader chose; the server checks it exists and that this staff member may write content.
  const category=picked||d.categories[0]?.id||''
  async function load(f?:File){
    if(!f||busy)return
    if(!category){M('Add a category before uploading audio.');return}
    // F-008 — instant feedback; the server action re-validates name, MIME type and size.
    const invalid=validateUpload(f);if(invalid){M(invalid);return}
    F(f);S(false);B(true);M('')
    const r=await api.requestUpload({name:f.name,type:f.type,size:f.size})
    if(!r.ok){M(r.error);B(false);return}
    if(r.data.uploadUrl){
      // Sprint 5.8 — the real PUT straight to R2, bound to the declared length. A stop (network, timeout, refused
      // link) offers Retry with the same file.
      try{await putFile(r.data.uploadUrl,f,p=>M(`Uploading… ${p}%`),r.data.size)}
      catch{M(UPLOAD_ERRORS.stopped);B(false);S(true);return}
    }else{
      // Mock mode: there is no URL, so the demo keeps its simulated progress and its ?mockUpload=stopped switch.
      for(const n of [0,35,70,100]){
        if(!navigator.onLine||new URLSearchParams(location.search).get('mockUpload')==='stopped'){M(UPLOAD_ERRORS.stopped);B(false);S(true);return}
        M(`Uploading… ${n}%`);await new Promise(r=>setTimeout(r,120))
      }
    }
    // Live: the server probes the stored file, so the browser's duration is not sent at all.
    const seconds=r.data.uploadUrl?undefined:Math.round(await fileDuration(f))
    const ok=await api.confirmUpload(r.data.key,{title:f.name.replace(/\.(mp3|m4a)$/i,''),categoryId:category,...(seconds!==undefined&&{durationSeconds:seconds})})
    M(ok.ok?(r.data.uploadUrl?'Uploaded. Add the transcript when you are ready.':'Uploaded. Creating transcript…'):ok.error);B(false);if(ok.ok)done(ok.data)
  }
  return <div className="upload" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();void load(e.dataTransfer.files[0])}}>
    <label>Category<select value={category} disabled={busy} onChange={e=>C(e.target.value)}>{d.categories.map(c=><option value={c.id} key={c.id}>{c.title}</option>)}</select></label>
    {!d.categories.length&&<small>Add a category before uploading audio.</small>}
    <label>Drop an MP3 or M4A here, or browse<input className="block" type="file" accept=".mp3,.m4a,audio/mpeg,audio/mp4,audio/x-m4a" disabled={busy||!category} onChange={e=>load(e.target.files?.[0])}/></label><small>Up to 300 MB</small><span role="status">{msg}</span>{stopped&&<button type="button" className="outline" onClick={()=>void load(chosen??undefined)}>Retry</button>}</div>
}

function AudioEditor({a}:{a:AudioItem}){
  const {d,owner,run,confirm}=useAdmin(),router=useRouter(),{save,note,line}=useSave(),audio=useAudioChoice(),[pending,setPending]=useState(false)
  // D54 — the track's file, for its audio card (lessons get theirs with the module).
  const file=useSWR(a.audioFileId?['audio-file',a.audioFileId]:null,([,id])=>read(api.getAudioFile(id)))
  const current=a.audioFileId?file.data??(file.data===null?{id:a.audioFileId,name:'Audio file',mime:null,bytes:null,durationSeconds:a.durationSeconds,uploadedBy:null,createdAt:'',usedIn:[]}:undefined):undefined
  // Changing the file of live audio is the owner's (guard_content); the transcript-copy rule is the server's (D54).
  const locked=!owner&&a.status==='published'
  async function submit(form:HTMLFormElement){
    const v=values(form)
    if(await save(()=>api.saveAudio(a.id,{title:v.Title,categoryId:v.Category,description:v['Short description'],coverAlt:v['Alt text'],...audioFields(audio.choice)}),'Audio saved','Audio not saved.',a.id))audio.setChoice(null)
  }
  const busy=pending||!!audio.uploading
  return <>{line}<div className="editor-grid">
    <form id="audio-form" className="form-stack" aria-busy={pending} onSubmit={async e=>{e.preventDefault();if(busy)return;const f=e.currentTarget;setPending(true);try{await submit(f)}finally{setPending(false)}}}>
      <Field label="Title" value={a.title} required/>
      <label>Category<select name="Category" defaultValue={a.categoryId}>{d.categories.map(c=><option value={c.id} key={c.id}>{c.title}</option>)}</select></label>
      <Field label="Short description" type="area" value={a.description}/>
      {/* PLAN.md Sprint 5.8 — the cover file input comes back with real cover uploads (media service). Until then it would do nothing. */}
      <Field label="Alt text" value={a.coverAlt}/>
      <AudioCard title="Audio file" state={audio} current={current} loading={!!a.audioFileId&&file.data===undefined&&!file.error}
        error={file.error?{message:file.error instanceof Error?file.error.message:undefined,retry:()=>void file.mutate()}:undefined}
        locked={locked} lockedText="Only the owner can change the file of live audio." saveLabel="Save changes"/>
    </form>
    <aside className="editor-side">
      <Controls t={{id:a.id,kind:'audio',title:a.title,group:'Free audio',duration:a.durationSeconds,getSourceUrl:source(a.id,'audio')}}/>
      <p><span className="badge">{statuses[a.status]}</span> · {formatDuration(a.durationSeconds)}</p>
      <Action quiet href={'/admin/transcripts/'+a.id}>Transcript · {ts(a.transcriptStatus)}</Action>
      <PublishBlockers item={a}/>
      {owner?<div className="filters">{[a.status==='published'?'Unpublish':'Publish','Archive','Delete permanently'].map(v=><button key={v} className={v==='Delete permanently'?'outline danger':'outline'} onClick={()=>confirm(v==='Archive'?'Archive this audio? It will be hidden from the site but can be restored.':v==='Delete permanently'?"This permanently deletes this audio and its details. Its file stays in the audio library. This can't be undone.":v,v,async()=>{if(v==='Delete permanently'){if(await run(()=>api.removeAudio(a.id)))router.push('/admin/audio')}else await run(()=>api.setStatus(a.id,v==='Publish'?'published':v==='Archive'?'archived':'draft'))})}>{v}</button>)}</div>:<p>Only the owner can publish. Your changes are saved as a draft.</p>}
    </aside>
    <div className="savebar"><button form="audio-form" className="pill" disabled={busy} aria-disabled={busy}>{pending?'Saving…':'Save changes'}</button>{note(a.id)}</div>
  </div></>
}

export function AudioAdmin({id}:{id?:string}){
  const {d,run,owner}=useAdmin(),images=useImages(),router=useRouter(),[q,Q]=useState(''),[category,C]=useState(''),[status,S]=useState(''),[panel,P]=useState('')
  const a=d.audio.find(a=>a.id===id)
  if(id&&!a)return <Missing/>
  if(a)return <AudioEditor a={a}/>
  // D20 — a visual list: cover, status (dot + word), length and transcript state; drag the handle to reorder.
  const rows=d.audio.filter(a=>a.title.toLowerCase().includes(q.toLowerCase())&&(!category||a.categoryId===category)&&(!status||a.status===status))
  const count=(s:string)=>d.audio.filter(a=>!s||a.status===s).length
  const tone=(s:string)=>s==='published'||s==='approved'?'ok':s==='failed'?'no':s==='none'?'':'wa'
  return <>
    <div className="list-actions"><button className="outline" onClick={()=>P('categories')}>Manage categories</button><button className="pill" onClick={()=>P('upload')}><Plus size={16} aria-hidden/>Upload audio</button></div>
    <div className="filters list-filters">
      {[['','All'],['published','Published'],['draft','Drafts'],['archived','Archived']].map(([s,l])=><button key={s} aria-pressed={status===s} onClick={()=>S(s)}>{l} · {count(s)}</button>)}
      <select aria-label="Category" value={category} onChange={e=>C(e.target.value)}><option value="">All categories</option>{d.categories.map(c=><option value={c.id} key={c.id}>{c.title}</option>)}</select>
      <input className="list-search" aria-label="Search audio" placeholder="Search audio…" value={q} onChange={e=>Q(e.target.value)}/>
    </div>
    {panel&&<Dialog close={()=>P('')} title={panel==='upload'?'Upload audio':'Manage categories'}>{panel==='upload'?<Upload done={id=>{P('');router.push('/admin/audio/'+id)}}/>:<>{d.categories.map(c=><p key={c.id}><Plain s={c.title}/>{c.status==='draft'&&<> <span className="badge">{statuses.draft}</span>{owner&&<> <button type="button" className="textlink" onClick={()=>run(()=>api.setStatus(c.id,'published'))}>Publish</button></>}</>}</p>)}<form className="form-stack" onSubmit={async e=>{e.preventDefault();const f=values(e.currentTarget),id=crypto.randomUUID();if(await run(async()=>{const r=await api.saveCategory({id,title:f.Title,slug:id,description:f.Description,sortOrder:d.categories.length});return r.ok&&owner?api.setStatus(id,'published'):r}))P('')}}><Field label="Title" required/><Field label="Description"/><button className="pill">Save</button></form></>}</Dialog>}
    {rows.length?<ol className="content-list">{rows.map(a=><li key={a.id} className="content-item" draggable onDragStart={e=>e.dataTransfer.setData('text/plain',a.id)} onDragOver={e=>e.preventDefault()} onDrop={e=>run(()=>api.reorder('audio',e.dataTransfer.getData('text/plain'),a.id))}>
      <span className="content-thumb"><Image src={coverFor(a,images).src} alt="" style={focalStyle(coverFor(a,images).focal)} fill sizes="72px"/>{!a.coverUrl&&<Link href={'/admin/audio/'+a.id} className="content-addcover" title="This audio shows placeholder art until you add a cover">Add cover</Link>}</span>
      <div className="content-main"><Link href={'/admin/audio/'+a.id}><b><Plain s={a.title}/></b></Link><small><Plain s={d.categories.find(c=>c.id===a.categoryId)?.title||''}/> · {formatDuration(a.durationSeconds)}</small></div>
      <span className={'st '+tone(a.status)}>{statuses[a.status]}</span>
      <span className="content-meta">Transcript<span className={'st '+tone(a.transcriptStatus)}>{ts(a.transcriptStatus)}</span></span>
      <span className="content-grip" title="Drag to reorder"><GripVertical size={18} aria-hidden/></span>
    </li>)}</ol>:<p>{d.audio.length?'Nothing matches these filters.':'No audio yet. Upload your first audio to get started.'}</p>}
  </>
}

export function PublishBlockers({item}:{item:AudioItem|Lesson}){
  const lesson='moduleId' in item
  const here=lesson?`/admin/courses/${item.tierId}/${item.moduleId}`:'/admin/audio/'+item.id
  const needs:{key:string;node:React.ReactNode}[]=[]
  if(!item.title.trim())needs.push({key:'title',node:<Link href={here}>Add a title</Link>})
  // D54 — a lesson has audio when it points at a library file.
  if(lesson&&!item.audioFileId)needs.push({key:'audio',node:<Link href={here}>Add audio</Link>})
  if(item.transcriptStatus!=='approved')needs.push({key:'transcript',node:<Link href={'/admin/transcripts/'+item.id}>Approve the transcript</Link>})
  if(!needs.length)return null
  return <p className="fine">Before publishing: {needs.map((n,i)=><span key={n.key}>{i?' \u00b7 ':''}{n.node}</span>)}</p>
}

function Review({item}:{item:AudioItem|Lesson}){
  const {run,confirm,owner}=useAdmin()
  const locked=item.status==='published'&&!canChangeLiveTranscript(owner?'owner':'assistant')
  const initial=item.transcriptDraftMd??item.transcriptMd??''
  const [md,M]=useState(initial),[saving,S]=useState(''),[error,E]=useState('')
  const kind='moduleId' in item?'lesson':'audio'
  // D43 - the version this screen loaded (the raw database string) and the text stored at it. Every save is made over
  // that version and moves it on; a draft someone else changed meanwhile is refused until the page is reloaded.
  const at=useRef({version:item.version,saved:initial})
  const saveDraft=async()=>{const text=md,r=await api.saveTranscript(item.id,text,at.current.version);if(r.ok)at.current={version:r.data??at.current.version,saved:text};return r}
  // Sprint 5.9a - the browser may read the words, but the server verifies the bytes are UTF-8 and within the cap.
  async function load(f?:File){
    if(!f)return
    const problem=transcriptFileProblem(f)
    if(problem){E(problem);return}
    const data=new FormData();data.set('file',f)
    const r=await api.readTranscriptFile(data)
    if(!r.ok){E(r.error);return}
    E('');M(r.data);S('Loaded. Save the draft when you are ready.')
  }
  return <><div className="sticky-player"><Controls t={{id:item.id,kind,title:item.title,group:'Transcripts',duration:item.durationSeconds,getSourceUrl:source(item.id,kind)}}/></div>
    {item.transcriptStatus==='none'&&!md&&<p className="fine">No transcript yet. Paste the words or upload a .txt/.md file, then save a draft and approve it.</p>}
    <label className="form-stack">Transcript<textarea className="measure" rows={18} value={md} readOnly={locked} onChange={e=>{M(e.target.value);S('Saving\u2026');E('')}} onBlur={async()=>{if(saving==='Saving\u2026'){if(await run(saveDraft))S('Saved')}}}/></label>
    {!locked&&<label>Upload a transcript file<input type="file" accept=".txt,.md,text/plain,text/markdown" onChange={e=>{void load(e.target.files?.[0]);e.currentTarget.value=''}}/><small>{TRANSCRIPT_FILE_HINT}</small></label>}
    {error&&<p role="alert">{error}</p>}
    <small role="status">{saving}</small>
    {item.status==='published'&&item.transcriptMd&&item.transcriptStatus!=='approved'&&<p className="fine">The site still shows the last approved transcript. Your changes appear once you approve them.</p>}
    {/* F-02 - on live content only the owner (or the flag) may change the transcript; on drafts both can approve. */}
    {locked?<p>Only the owner can change the transcript of live content.</p>:<div className="filters"><button onClick={()=>run(saveDraft)}>Save draft</button><button onClick={()=>confirm('Approve this transcript? It will appear on the site with this audio.','Approve and publish transcript',()=>run(async()=>{
      // R-05 - what is approved is the stored draft at this screen's version. Unsaved edits are saved first (over that
      // version, D43), then the version the save returned is approved.
      if(md!==at.current.saved){const r=await saveDraft();if(!r.ok)return r}
      return api.approveTranscript(item.id,md,at.current.version)
    }))}>Approve and publish transcript</button>{owner&&item.transcriptDraftMd!=null&&<button className="outline danger" onClick={()=>confirm('Discard this draft? The approved transcript, if there is one, stays on the site.','Discard draft',()=>run(async()=>{const r=await api.discardTranscript(item.id,at.current.version);if(r.ok){const next=item.transcriptMd??'';M(next);at.current={version:r.data??at.current.version,saved:next};S('Draft discarded')}return r}))}>Discard draft</button>}</div>}
    {item.transcriptStatus==='failed'&&!locked&&<p>The transcript couldn&apos;t be created. <button className="textlink" onClick={()=>run(()=>api.regenerateTranscript(item.id))}>Try again</button></p>}</>
}

export function Transcripts({id}:{id?:string}){
  const {d}=useAdmin(),[filter,F]=useState('')
  // PLAN.md 5.9a - every lesson and audio item is listed, including one with no transcript yet. None may be hidden.
  const all=[...d.audio,...d.lessons]
  if(id){const item=all.find(a=>a.id===id);return item?<Review item={item}/>:<Missing/>}
  const rows=all.filter(a=>!filter||a.transcriptStatus===filter)
  return <><p>Paste the transcript for each audio or lesson, or upload a .txt/.md file, then save a draft and approve it. Nothing is shown on the site until you approve it.</p><div className="filters">{['','none','draft','approved','processing','failed'].map(s=><button key={s} aria-pressed={s===filter} onClick={()=>F(s)}>{s?(s==='failed'?'Failed':ts(s)):'All'}</button>)}</div>{rows.length?<Table cols={['Title','Status','']}>{rows.map(a=><tr key={a.id}><td><Link href={'/admin/transcripts/'+a.id}><Plain s={a.title}/></Link></td><td>{ts(a.transcriptStatus)}</td><td>{a.transcriptStatus==='none'?<Link href={'/admin/transcripts/'+a.id}>Add transcript</Link>:null}</td></tr>)}</Table>:<p>All caught up. There are no transcripts to review.</p>}</>
}
