'use client'
import {useEffect,useId,useRef,useState} from 'react'
import useSWRInfinite from 'swr/infinite'
import {Music,Plus} from 'lucide-react'
import {useAdmin} from './shared'
import * as api from '@/app/actions/admin'
import {read} from '@/lib/client'
import {validateUpload,UPLOAD_ERRORS} from '@/lib/upload'
import {putFile} from '@/lib/upload-client'
import {clock} from '@/lib/format'
import {fileSize,usedIn,type AudioFile} from '@/lib/course-admin'
import {Plain} from '../editorial'
import {Dialog,Failure,SkeletonRow,SkeletonText} from '../states'
import type {Result} from '@/lib/types'
import {useToast,SavedNote,failure} from './toast'

// D54 — the audio library as lessons and free audio share it: the save feedback, the audio card on an item's editor
// and the picker. The rules are the database's (guard_content, delete_audio_file); the UI hides what a role can't do.

/** Reads the real duration from the local file before upload (F-006); 0 if the browser can't tell. */
export function fileDuration(f:File){return new Promise<number>(resolve=>{const url=URL.createObjectURL(f),a=new Audio();const done=(n:number)=>{URL.revokeObjectURL(url);resolve(Number.isFinite(n)?n:0)};a.preload='metadata';a.onloadedmetadata=()=>done(a.duration);a.onerror=()=>done(0);a.src=url;setTimeout(()=>done(0),5000)})}

/** One save: a toast for the result, the item's "Saved · just now" and the screen's save line. */
export function useSave(){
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
export type Saving=ReturnType<typeof useSave>

/** What the next save does to the item's audio. */
export type Choice={kind:'file';file:AudioFile}|{kind:'upload';key:string;name:string;seconds?:number}|{kind:'remove'}
/** The save fields for a choice: a library file, a new upload (its ticket), null to take the file off, or nothing. */
export function audioFields(c:Choice|null){
  return c?.kind==='file'?{audioFileId:c.file.id}:c?.kind==='upload'?{uploadKey:c.key,...(c.seconds!==undefined&&{durationSeconds:c.seconds})}:c?.kind==='remove'?{audioFileId:null}:{}
}
/** The card's state, kept by the editor so its save can read the choice and wait for an upload. */
export function useAudioChoice(){
  const [choice,setChoice]=useState<Choice|null>(null),[uploading,setUploading]=useState('')
  return {choice,setChoice,uploading,setUploading}
}
const ACCEPT='.mp3,.m4a,audio/mpeg,audio/mp4,audio/x-m4a'

/**
 * The audio card: the item's file (or the empty state), Choose from library, Upload new, Remove audio. A change is
 * shown as "Not saved yet" until the editor saves. `locked` — an assistant on a live item (D54: owner only).
 */
export function AudioCard({title,state,current,loading,error,locked,lockedText,saveLabel}:{title:string;state:ReturnType<typeof useAudioChoice>;
  current?:AudioFile;loading?:boolean;error?:{message?:string;retry:()=>void};locked:boolean;lockedText:string;saveLabel:string}){
  const {run}=useAdmin(),{choice,setChoice,uploading,setUploading}=state,heading=useId()
  const [picking,setPicking]=useState(false),[problem,setProblem]=useState('')
  const input=useRef<HTMLInputElement>(null)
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
  const savedId=current?.id
  return <section className="panel audio-card" aria-labelledby={heading}>
    <h4 id={heading}>{title}</h4>
    {!choice&&loading?<SkeletonText lines={2}/>
    :!choice&&error?<div role="alert"><p>Couldn&apos;t load this file&apos;s details.{error.message?` ${error.message}`:''}</p><button type="button" className="outline compact" onClick={error.retry}>Try again</button></div>
    :shown?<div className="audio-file"><Music aria-hidden size={22}/><div><b><Plain s={shown.name}/></b><small>{[shown.durationSeconds?clock(shown.durationSeconds):'',fileSize(shown.bytes)].filter(Boolean).join(' · ')||'Length shown after saving'}</small>
        {choice&&<small className="pending-change">Not saved yet — {saveLabel} to use it.</small>}</div></div>
    :<div className="audio-empty"><p>No audio yet.</p><p className="fine">{choice?.kind==='remove'?`The audio comes off when you ${saveLabel.toLowerCase()}.`:'Choose a file that is already uploaded, or upload a new one.'}</p></div>}
    {locked?<p className="fine">{lockedText}</p>
      :<div className="filters">
        <button type="button" className="outline compact" disabled={!!uploading} onClick={()=>setPicking(true)}>Choose from library</button>
        <button type="button" className="outline compact" disabled={!!uploading} onClick={()=>input.current?.click()}>Upload new</button>
        {(shown||choice)&&<button type="button" className="textlink" disabled={!!uploading} onClick={()=>setChoice(shown&&savedId?{kind:'remove'}:null)}>{shown?'Remove audio':'Undo'}</button>}
        <input ref={input} type="file" hidden accept={ACCEPT} aria-hidden tabIndex={-1} onChange={e=>{void upload(e.target.files?.[0]);e.target.value=''}}/>
      </div>}
    {uploading&&<p className="fine" role="status">{uploading}</p>}
    {problem&&<p role="alert">{problem}</p>}
    {picking&&<AudioPicker current={choice?.kind==='file'?choice.file.id:savedId} close={()=>setPicking(false)}
      use={f=>{setChoice(f.id===savedId?null:{kind:'file',file:f});setPicking(false)}} uploadNew={()=>{setPicking(false);input.current?.click()}}/>}
  </section>
}

/** D54 — every uploaded file, newest first, searched on the server; each says where it is used. The owner may delete a
 *  file nothing uses (public.delete_audio_file refuses anything else). */
export function AudioPicker({current,close,use,uploadNew}:{current?:string;close:()=>void;use:(f:AudioFile)=>void;uploadNew:()=>void}){
  const {owner,confirm}=useAdmin(),{save}=useSave()
  const [q,setQ]=useState(''),[search,setSearch]=useState('')
  useEffect(()=>{const t=setTimeout(()=>setSearch(q.trim()),300);return()=>clearTimeout(t)},[q])
  const getKey=(i:number,prev:{next:string|null}|null)=>prev&&!prev.next?null:['audio-files',search,i===0?null:prev!.next] as const
  const {data,error,size,setSize,mutate,isValidating}=useSWRInfinite(getKey,([,s,cursor])=>read(api.listAudioFiles({...(s&&{search:s}),...(cursor&&{cursor})})),{revalidateFirstPage:false,revalidateOnFocus:false})
  const files=(data??[]).flatMap(p=>p.files),more=!!data?.[data.length-1]?.next,loadingMore=!!data&&size>data.length&&!error
  const date=(s:string)=>s?new Date(s).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}):''
  const remove=(f:AudioFile)=>confirm(`Delete “${f.name}”? No lesson or free audio uses it. The file is deleted for good and can’t be restored.`,'Delete file',
    async()=>{if(await save(()=>api.deleteAudioFile(f.id),`“${f.name}” deleted`,'File not deleted.',f.id))await mutate()})
  return <Dialog title="Choose audio" close={close}>
    <div className="picker">
      <label>Search audio files<input type="search" value={q} onChange={e=>setQ(e.target.value)} placeholder="File name or title"/></label>
      {!data&&error?<Failure retry={()=>void mutate()} detail={error instanceof Error?error.message:undefined}/>
      :!data?<SkeletonRow rows={4} cols={2}/>
      :!files.length?<div className="empty-state"><p>{search?`No audio files match “${search}”.`:'No audio files yet. Upload one to get started.'}</p></div>
      :<ul className="file-list">{files.map(f=><li key={f.id}>
        <div className="file-info"><b><Plain s={f.name}/></b>
          <small>{[clock(f.durationSeconds),fileSize(f.bytes),date(f.createdAt),f.uploadedBy?`by ${f.uploadedBy}`:''].filter(Boolean).join(' · ')}</small>
          <small>{usedIn(f)}</small></div>
        <div className="file-actions">
          {f.id===current?<span className="badge">In use here</span>:<button type="button" className="outline compact" aria-label={`Use ${f.name}`} onClick={()=>use(f)}>Use</button>}
          {owner&&!f.usedIn.length&&f.id!==current&&<button type="button" className="textlink danger" aria-label={`Delete ${f.name}`} onClick={()=>remove(f)}>Delete</button>}
        </div>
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
