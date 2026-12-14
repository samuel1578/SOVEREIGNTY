'use client'
/* eslint-disable @next/next/no-img-element -- the chosen file is a local blob: URL, which next/image can't optimise */
import {useEffect,useRef,useState,type KeyboardEvent,type PointerEvent,type ReactNode} from 'react'
import useSWR from 'swr'
import Link from 'next/link'
import Image from 'next/image'
import {ArrowLeft} from 'lucide-react'
import * as api from '@/app/actions/media'
import {read} from '@/lib/client'
import {CENTRE,focalStyle} from '@/lib/home-media'
import {IMAGE_ACCEPT,MAX_ALT_LENGTH,MAX_IMAGE_MB,canEditImages,clampFocal,imageErrorMessage,isImageError,validateAlt,validateImage,validatePixels,validateWidth} from '@/lib/image-upload'
import {readImageInfo} from '@/lib/image-info'
import type {FocalPoint,ImageAspect,ImageErrorCode,ImageSection,ImageSlotDef,ImageSlotView,SlotHistoryEntry,UploadTicket} from '@/lib/media-types'
import type {Result} from '@/lib/types'
import {useAdmin} from './shared'
import {useRole} from '../shell'
import {Dialog,Failure,Missing,SkeletonCard,SkeletonText} from '../states'
import {USE_MOCKS} from '@/lib/config'
import {blockingFields,type BlockingField} from '@/lib/copy'
import {Action} from '../editorial'

// PLAN.md Sprint 4.2 — the owner replaces any site image, section by section.
// Mocks off (PLAN.md 5.6/5.7, D39): a change is a draft. The site changes when the owner publishes the section's page
// here or in Site text, which publishes that page's text and images together.
const plural=(n:number,word:string)=>`${n} ${word}${n===1?'':'s'}`
const ratio=(a:ImageAspect)=>a==='free'?undefined:a.replace(':',' / ')
const shape=(a:ImageAspect)=>a==='free'?'Any shape':`Shape ${a}`
const explain=(r:{error:string;fieldErrors?:Record<string,string>},def:ImageSlotDef)=>imageErrorMessage(r.error,{minWidth:def.minWidth,slots:r.fieldErrors?.slots})
/** A failed connection becomes an ordinary failure, so the form keeps everything that was chosen. */
async function attempt<T>(fn:()=>Promise<Result<T>>):Promise<Result<T>>{try{return await fn()}catch{return{ok:false,error:'stopped'}}}

export function Images({section}:{section?:string}){
  const role=useRole(),{data,error,mutate}=useSWR(canEditImages(role)?['images',role]:null,()=>read(api.listImageSections()))
  // UX only — the service re-checks the role and MFA on every call.
  if(!canEditImages(role)||error?.message==='forbidden')return <div className="panel"><p>{imageErrorMessage('forbidden')}</p><Action href="/admin">Dashboard</Action></div>
  if(error)return <Failure retry={()=>void mutate()}/>
  if(!data)return <SkeletonCard count={section?2:6}/>
  if(!section)return <Sections sections={data}/>
  const s=data.find(x=>x.key===section)
  return s?<SectionSlots section={s}/>:<Missing/>
}

function Sections({sections}:{sections:ImageSection[]}){
  if(!sections.length)return <p>No images yet.</p>
  return <><p>Choose a part of the site to change its images.</p>
    <ul className="image-sections">{sections.map(s=>{const unset=s.slots.filter(x=>x.isDefault).length
      const pending=s.slots.filter(x=>x.pending).length
      return <li key={s.key} className="image-card"><Link href={'/admin/images/'+s.key}>
        <span className="image-strip" aria-hidden>{s.slots.slice(0,4).map(x=><span key={x.def.key}><Image src={x.src} alt="" fill sizes="120px" style={focalStyle(x.value.focal)}/></span>)}</span>
        <b>{s.label}</b><small>{plural(s.slots.length,'image')} · {unset} using default{pending?` · ${pending} not published`:''}</small>
      </Link></li>})}</ul></>
}

type Open={kind:'replace'|'history';key:string}
function SectionSlots({section}:{section:ImageSection}){
  const {run,confirm,owner}=useAdmin(),pending=section.slots.filter(s=>s.pending).length,[open,O]=useState<Open|null>(null),opener=useRef<HTMLButtonElement|null>(null)
  const show=(kind:Open['kind'],key:string,el:HTMLButtonElement)=>{opener.current=el;O({kind,key})}
  // A publish the copy rules stop (required text left empty) names each field, with a link to it in Site text.
  const [blocked,setBlocked]=useState<BlockingField[]>([])
  const publish=()=>run(async()=>{const r=await attempt(()=>api.publishImages(section.key));setBlocked(r.ok?[]:blockingFields(r.fieldErrors));return r},'Published. The website now shows the new images.')
  const close=()=>{O(null);requestAnimationFrame(()=>opener.current?.focus())}
  const at=section.slots.find(s=>s.def.key===open?.key)
  return <>
    <Link className="textlink" href="/admin/images"><ArrowLeft size={16} aria-hidden/>All sections</Link>
    <h2 className="admin-sec">{section.label}</h2>
    {!section.slots.length&&<p>No images yet.</p>}
    <ul className="image-slots">{section.slots.map(s=><li key={s.def.key} className="image-card">
      <span className="image-shot" style={{aspectRatio:ratio(s.def.aspect)??'3 / 2'}}>
        <Image src={s.src} alt={s.alt} fill sizes="(max-width:767px) 100vw, 400px" style={focalStyle(s.value.focal)}/>
      </span>
      <div className="image-card-top"><h3>{s.def.label}</h3>{s.isDefault&&<span className="badge">Default</span>}{s.pending&&<span className="badge">Not published</span>}</div>
      <p className="fine">Where it shows: {s.def.usage}</p>
      <p className="fine">{shape(s.def.aspect)} · At least {s.def.minWidth} px wide{s.def.decorative?' · Decorative':''}</p>
      <div className="image-actions">
        <button type="button" className="pill" onClick={e=>show('replace',s.def.key,e.currentTarget)}>Replace<span className="sr-only"> {s.def.label}</span></button>
        <button type="button" className="outline" onClick={e=>show('history',s.def.key,e.currentTarget)}>History<span className="sr-only"> of {s.def.label}</span></button>
        {!s.isDefault&&<button type="button" className="textlink" onClick={()=>confirm(USE_MOCKS?`Reset ${s.def.label} to the default image? Your image stays in its history.`:`Use the default image for ${s.def.label}? It goes live when the page is published.`,'Reset to default',()=>run(async()=>{const r=await attempt(()=>api.resetSlot(s.def.key));return r.ok?r:{...r,error:explain(r,s.def)}},USE_MOCKS?'Saved.':'Draft saved. Publish the page to show it on the website.'))}>Reset to default<span className="sr-only">: {s.def.label}</span></button>}
        {s.pending&&<button type="button" className="textlink" onClick={()=>confirm(`Throw away the unpublished change to ${s.def.label}?`,'Discard change',()=>run(()=>attempt(()=>api.discardSlotDraft(s.def.key)),'Change discarded.'))}>Discard change<span className="sr-only">: {s.def.label}</span></button>}
      </div>
    </li>)}</ul>
    {!USE_MOCKS&&<div className="publish-bar" role="region" aria-label="Publish">
      <p>{pending?`${pending} unpublished image change${pending===1?'':'s'} in ${section.label}.`:'No unpublished changes. The website shows these images.'}</p>
      {pending>0&&<div className="actions">{owner
        ?<button type="button" className="pill" onClick={()=>confirm(`Publish the ${section.label} page? Its unpublished text changes go live too.`,'Publish page',publish)}>Publish page</button>
        :<p className="fine">The owner publishes these changes.</p>}</div>}
      {blocked.length>0&&<div className="publish-blocked" role="alert">
        <p>The page wasn&rsquo;t published. Fix this text in Site text first:</p>
        <ul>{blocked.map(b=><li key={b.key}><Link href={b.href}>{b.label}</Link> <span className="fine">({b.section})</span>: {b.why}</li>)}</ul>
      </div>}
    </div>}
    {at&&open?.kind==='replace'&&<Replace slot={at} close={close}/>}
    {at&&open?.kind==='history'&&<History slot={at} close={close}/>}
  </>
}

/** Real pixel size of a local image, or null when the browser can't read it. */
const imageSize=(url:string)=>new Promise<{width:number;height:number}|null>(done=>{const i=new window.Image();i.onload=()=>done({width:i.naturalWidth,height:i.naturalHeight});i.onerror=()=>done(null);i.src=url})

/** PUTs the file to the ticket's address with progress. Resolves with an error code, or null when it arrived. */
function send(ticket:UploadTicket,file:File,signal:AbortSignal,progress:(n:number)=>void):Promise<ImageErrorCode|null>{
  return new Promise(done=>{
    const x=new XMLHttpRequest()
    x.open('PUT',ticket.uploadUrl)
    for(const [k,v] of Object.entries(ticket.headers))x.setRequestHeader(k,v)
    x.upload.onprogress=e=>{if(e.lengthComputable)progress(Math.round(e.loaded/e.total*100))}
    x.onload=()=>done(x.status>=200&&x.status<300?null:isImageError(x.responseText)?x.responseText:'stopped')
    x.onerror=x.onabort=()=>done('stopped')
    signal.addEventListener('abort',()=>x.abort())
    x.send(file)
  })
}

type Picked={file:File;url:string;width:number;height:number}
type Step='edit'|'uploading'|'processing'|'done'
function Replace({slot:{def,value,isDefault,alt:was},close}:{slot:ImageSlotView;close:()=>void}){
  const {run}=useAdmin()
  const [picked,P]=useState<Picked|null>(null),[alt,A]=useState(isDefault?'':was),[focal,F]=useState<FocalPoint>(CENTRE)
  const [step,S]=useState<Step>('edit'),[pct,setPct]=useState(0),[fileError,setFileError]=useState(''),[altError,setAltError]=useState('')
  const [failed,setFailed]=useState('')
  const url=useRef(''),abort=useRef<AbortController|null>(null),picking=useRef(0),altInput=useRef<HTMLInputElement>(null),fileInput=useRef<HTMLInputElement>(null),finished=useRef<HTMLParagraphElement>(null),submit=useRef<HTMLButtonElement>(null)
  /** The processed upload of the chosen file, so a retry after it doesn't send the file again. */
  const uploaded=useRef('')
  const busy=step==='uploading'||step==='processing'
  // Closing the dialog stops the upload and frees the preview. `picking` also voids a file still being read.
  useEffect(()=>()=>{picking.current=-1;abort.current?.abort();if(url.current)URL.revokeObjectURL(url.current)},[])
  useEffect(()=>{if(failed)submit.current?.focus()},[failed])
  useEffect(()=>{if(step==='done')finished.current?.focus()},[step])

  async function choose(f?:File){
    if(!f||busy)return
    const turn=++picking.current
    setFailed('');setFileError('')
    const bad=validateImage(f)
    if(bad){setFileError(imageErrorMessage(bad));return}
    // F-06 — pixel limits come from the header, before the browser decodes anything.
    const info=readImageInfo(await f.arrayBuffer().catch(()=>new ArrayBuffer(0))),refused=!info||info.mime!==f.type?'type':validatePixels(info.width,info.height)
    if(turn!==picking.current)return
    if(refused){setFileError(imageErrorMessage(refused));return}
    const next=URL.createObjectURL(f),size=await imageSize(next)
    if(turn!==picking.current){URL.revokeObjectURL(next);return}
    const code=size?validateWidth(size.width,def.minWidth):'type'
    if(!size||code){URL.revokeObjectURL(next);setFileError(imageErrorMessage(code??'type',{minWidth:def.minWidth})+(size?` This one is ${size.width} pixels wide.`:''));return}
    if(url.current)URL.revokeObjectURL(url.current)
    url.current=next;uploaded.current=''
    P({file:f,url:next,...size});F(CENTRE)
  }

  async function save(){
    if(busy)return
    const missing=picked?'':'Choose an image first.',badAlt=validateAlt(alt,def.decorative)??''
    setFileError(missing);setAltError(badAlt);setFailed('')
    if(!picked){fileInput.current?.focus();return}
    if(badAlt){altInput.current?.focus();return}
    const {file}=picked,stop=new AbortController()
    abort.current=stop
    const fail=(r:{error:string;fieldErrors?:Record<string,string>})=>{if(stop.signal.aborted)return;S('edit');setFailed(explain(r,def))}
    if(!uploaded.current){
      S('uploading');setPct(0)
      const ticket=await attempt(()=>api.requestImageUpload({slotKey:def.key,name:file.name,type:file.type,size:file.size}))
      if(!ticket.ok)return fail(ticket)
      if(stop.signal.aborted)return
      const error=await send(ticket.data,file,stop.signal,setPct)
      if(error)return fail({error})
      S('processing')
      const asset=await attempt(()=>api.finaliseImageUpload(ticket.data.assetId))
      if(!asset.ok)return fail(asset)
      uploaded.current=asset.data.id
    }
    if(stop.signal.aborted)return
    S('processing')
    let out:Result<unknown>={ok:false,error:'stopped'}
    await run(async()=>{out=await attempt(()=>api.assignSlot(def.key,{assetId:uploaded.current,alt,focal}));return out.ok?out:{...out,error:explain(out,def)}},USE_MOCKS?'Image replaced.':'Draft saved. Publish the page to show it on the website.')
    const r=out as Result<unknown>
    if(!r.ok)return fail(r)
    if(!stop.signal.aborted)S('done')
  }
  // Clears the mock failure switch first, as the page-level "Try again" does with ?mockError.
  function retry(){const u=new URL(location.href);if(u.searchParams.has('mockUpload')){u.searchParams.delete('mockUpload');history.replaceState(null,'',u)}void save()}

  if(step==='done')return <Dialog title={'Replace '+def.label} close={close} closeLabel="Done"><p ref={finished} tabIndex={-1} role="status">{USE_MOCKS?'Image replaced. It now shows on the site.':'Image saved as a draft. Publish the page to show it on the website.'}</p></Dialog>
  return <Dialog title={'Replace '+def.label} close={close}>
    <form className="form-stack image-replace" noValidate onSubmit={e=>{e.preventDefault();void save()}}>
      <p className="fine">{shape(def.aspect)} · At least {def.minWidth} px wide</p>
      <div className="upload" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();void choose(e.dataTransfer.files[0])}}>
        <label>{picked?'Drop a different image here, or browse':'Drop an image here, or browse'}<input ref={fileInput} className="block" type="file" accept={IMAGE_ACCEPT} disabled={busy} aria-invalid={!!fileError} aria-describedby="image-file-help image-file-error" onChange={e=>{void choose(e.target.files?.[0]);e.target.value=''}}/></label>
        <small id="image-file-help">JPEG, PNG, WebP or AVIF · Up to {MAX_IMAGE_MB} MB</small>
        {picked&&<small className="image-name">{picked.file.name} · {picked.width} × {picked.height} px</small>}
        <span id="image-file-error" role="alert">{fileError}</span>
      </div>
      {picked&&<>
        <FocalPicker url={picked.url} focal={focal} change={F} disabled={busy}/>
        <div><b className="image-label">Preview</b><span className="image-shot" style={{aspectRatio:ratio(def.aspect)??`${picked.width} / ${picked.height}`}}><img src={picked.url} alt="Preview of how the image will be cropped" style={{objectPosition:`${focal.x*100}% ${focal.y*100}%`}}/></span></div>
      </>}
      {def.decorative&&<p className="fine" id="image-decorative">This image is decorative. Screen readers skip it, so a description is optional.</p>}
      <label>{def.decorative?'Alt text (optional)':'Alt text'}<input ref={altInput} name="Alt text" value={alt} maxLength={MAX_ALT_LENGTH} required={!def.decorative} disabled={busy} aria-invalid={!!altError} aria-describedby={(def.decorative?'image-decorative':'image-alt-help')+' image-alt-error'} onChange={e=>{A(e.target.value);setAltError('')}}/></label>
      {!def.decorative&&<small id="image-alt-help">Describe the image for people who can&apos;t see it.</small>}
      <span id="image-alt-error" role="alert">{altError}</span>
      {step==='uploading'&&<progress className="image-progress" max={100} value={pct} aria-label="Upload progress"/>}
      {step==='processing'&&<progress className="image-progress" aria-label="Processing"/>}
      <Announce step={step} pct={pct}/>
      {failed&&<div className="image-failed" role="alert"><p>{failed}</p></div>}
      <button ref={submit} type={failed?'button':'submit'} className="pill" disabled={busy} onClick={failed?retry:undefined}>{busy?(step==='uploading'?'Uploading…':'Processing…'):failed?'Try again':'Replace image'}</button>
    </form>
    {value.updatedBy&&<p className="fine">Last changed by {value.updatedBy}</p>}
  </Dialog>
}

/** Progress in words for screen readers, in steps of 25% so it isn't read out on every event. */
function Announce({step,pct}:{step:Step;pct:number}):ReactNode{
  return <p className="status" aria-live="polite">{step==='uploading'?`Uploading… ${Math.floor(pct/25)*25}%`:step==='processing'?'Processing…':''}</p>
}

/** Click, drag or touch to move the point; arrow keys move it 1%, with Shift 10%; Home centres it. */
function FocalPicker({url,focal,change,disabled}:{url:string;focal:FocalPoint;change:(f:FocalPoint)=>void;disabled:boolean}){
  const place=(e:PointerEvent<HTMLDivElement>)=>{const r=e.currentTarget.getBoundingClientRect();change(clampFocal({x:(e.clientX-r.left)/r.width,y:(e.clientY-r.top)/r.height}))}
  const onKey=(e:KeyboardEvent)=>{
    const d=e.shiftKey?.1:.01,move={ArrowLeft:[-d,0],ArrowRight:[d,0],ArrowUp:[0,-d],ArrowDown:[0,d]}[e.key]
    if(disabled||!move&&e.key!=='Home')return
    e.preventDefault()
    change(move?clampFocal({x:focal.x+move[0],y:focal.y+move[1]}):CENTRE)
  }
  const x=Math.round(focal.x*100),y=Math.round(focal.y*100)
  return <div className="focal">
    <b className="image-label">Focal point</b>
    <p className="fine" id="focal-help">Choose the part that must stay in view. Click or drag on the image, or use the arrow keys.</p>
    <div className="focal-area" role="application" aria-roledescription="Focal point picker" aria-label="Focal point" aria-describedby="focal-help focal-readout" aria-disabled={disabled} tabIndex={0} onKeyDown={onKey}
      onPointerDown={e=>{if(disabled||!e.isPrimary)return;e.currentTarget.setPointerCapture(e.pointerId);place(e)}}
      onPointerMove={e=>{if(!disabled&&e.currentTarget.hasPointerCapture(e.pointerId))place(e)}}>
      <img src={url} alt="" draggable={false}/>
      <span className="focal-dot" aria-hidden style={{left:x+'%',top:y+'%'}}/>
    </div>
    <div className="focal-read"><output id="focal-readout" aria-live="polite">{x}% across · {y}% down</output><button type="button" className="textlink" disabled={disabled} onClick={()=>change(CENTRE)}>Centre</button></div>
  </div>
}

function History({slot:{def},close}:{slot:ImageSlotView;close:()=>void}){
  const {run,owner}=useAdmin(),[busy,B]=useState(false),[msg,M]=useState('')
  const {data,error,mutate}=useSWR(['image-history',def.key],()=>read(api.listSlotHistory(def.key)))
  // Delete asks first, inside this dialog: focus moves to the confirm button, and back to the row's Delete on cancel.
  const [asking,setAsking]=useState<SlotHistoryEntry|null>(null),opener=useRef<HTMLButtonElement|null>(null),yes=useRef<HTMLButtonElement>(null)
  useEffect(()=>{if(asking)yes.current?.focus()},[asking])
  async function use(h:SlotHistoryEntry){
    B(true);M('')
    let failed=''
    const ok=await run(async()=>{const r=await attempt(()=>api.assignSlot(def.key,{assetId:h.assetId,alt:h.alt,focal:h.focal}));if(r.ok)return r;failed=explain(r,def);return{...r,error:failed}},'Image replaced.')
    B(false)
    if(ok)close();else M(failed)
  }
  function ask(h:SlotHistoryEntry,el:HTMLButtonElement){opener.current=el;M('');setAsking(h)}
  function cancel(){setAsking(null);requestAnimationFrame(()=>opener.current?.focus())}
  async function remove(h:SlotHistoryEntry){
    B(true);M('')
    let failed=''
    // in-use (RT423) carries the slots' labels; any other failure gets its plain message.
    const ok=await run(async()=>{const r=await attempt(()=>api.deleteAsset(h.assetId));if(r.ok)return r;failed=explain(r,def);return{...r,error:failed}},'Image deleted.')
    B(false);setAsking(null)
    if(ok){await mutate();requestAnimationFrame(()=>document.querySelector<HTMLElement>('dialog.dialog[open] button')?.focus())}
    else{M(failed);requestAnimationFrame(()=>opener.current?.focus())}
  }
  return <Dialog title={`History of ${def.label}`} close={close} closeLabel="Close">
    {error?(isImageError(error.message)?<p>{imageErrorMessage(error.message)}</p>:<Failure retry={()=>void mutate()}/>):!data?<SkeletonText/>:!data.length?<p>No previous images yet.</p>:
      <ul className="image-history">{data.map(h=><li key={h.assetId}>
        <span className="content-thumb"><Image src={h.src} alt={h.alt} fill sizes="72px" style={focalStyle(h.focal)}/></span>
        <div className="content-main"><span className="image-name">{h.originalName}</span><small>{new Date(h.assignedAt).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})} · {h.assignedBy}</small></div>
        <button type="button" className="outline compact" disabled={busy} onClick={()=>void use(h)}>Use this one<span className="sr-only">: {h.originalName}</span></button>
        {owner&&<button type="button" className="textlink" disabled={busy} aria-expanded={asking?.assetId===h.assetId} onClick={e=>ask(h,e.currentTarget)}>Delete<span className="sr-only">: {h.originalName}</span></button>}
        {asking?.assetId===h.assetId&&<div className="image-confirm" role="group" aria-label={`Delete ${h.originalName}`}>
          <p>Delete {h.originalName} for good? It can&rsquo;t be used again.</p>
          <div className="actions">
            <button ref={yes} type="button" className="pill" disabled={busy} aria-busy={busy} onClick={()=>void remove(h)}>{busy?'Deleting…':'Delete image'}</button>
            <button type="button" className="textlink" disabled={busy} onClick={cancel}>Keep it</button>
          </div>
        </div>}
      </li>)}</ul>}
    <p role="alert">{msg}</p>
  </Dialog>
}
