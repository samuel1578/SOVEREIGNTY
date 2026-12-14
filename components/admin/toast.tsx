'use client'
// Admin save feedback: short toasts, no dependency. Successes go into a polite live region (role="status"), failures
// into an assertive one (role="alert"). Both regions are always in the page, so screen readers announce what is
// added to them. A success leaves after 4 s, a failure after 8 s; each can be dismissed.
import {createContext,useCallback,useContext,useEffect,useRef,useState,type ReactNode} from 'react'
import {X} from 'lucide-react'
import type {Result} from '@/lib/types'

export type Toast={kind:'ok'|'error';text:string}
type Shown=Toast&{id:number}
const ToastContext=createContext<(t:Toast)=>void>(()=>{})
export const useToast=()=>useContext(ToastContext)
const LIFE={ok:4000,error:8000}

export function Toasts({children}:{children:ReactNode}){
  const [list,setList]=useState<Shown[]>([]),next=useRef(0),timers=useRef(new Map<number,ReturnType<typeof setTimeout>>())
  const dismiss=useCallback((id:number)=>{clearTimeout(timers.current.get(id));timers.current.delete(id);setList(l=>l.filter(t=>t.id!==id))},[])
  const push=useCallback((t:Toast)=>{
    const id=++next.current
    setList(l=>[...l.slice(-3),{...t,id}])
    timers.current.set(id,setTimeout(()=>dismiss(id),LIFE[t.kind]))
  },[dismiss])
  useEffect(()=>{const all=timers.current;return()=>all.forEach(clearTimeout)},[])
  const item=(t:Shown)=><div key={t.id} className={'toast toast-'+t.kind}><span>{t.text}</span><button type="button" className="toast-close" aria-label="Dismiss" onClick={()=>dismiss(t.id)}><X aria-hidden size={16}/></button></div>
  return <ToastContext.Provider value={push}>{children}
    <div className="toasts">
      <div role="status" aria-live="polite">{list.filter(t=>t.kind==='ok').map(item)}</div>
      <div role="alert" aria-live="assertive">{list.filter(t=>t.kind==='error').map(item)}</div>
    </div>
  </ToastContext.Provider>
}

/** "just now", "3 min ago", then the time of day. */
export function ago(at:number,now=Date.now()){
  const s=Math.max(0,Math.round((now-at)/1000))
  if(s<60)return 'just now'
  if(s<3600)return `${Math.floor(s/60)} min ago`
  return new Date(at).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})
}
/** The inline "Saved · just now" beside what was saved; it keeps itself current. */
export function SavedNote({at}:{at:number}){
  const [now,setNow]=useState(()=>Date.now())
  useEffect(()=>{const i=setInterval(()=>setNow(Date.now()),15_000);return()=>clearInterval(i)},[])
  return <small className="saved-note">Saved · {ago(at,Math.max(now,at))}</small>
}

/** The words for a failed save: the server's own sentence, else a plain fallback. */
export const failure=(r:Result<unknown>|undefined)=>r&&!r.ok&&r.error?r.error:'Please check your connection and try again.'
