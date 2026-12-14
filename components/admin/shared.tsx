'use client'
import {createContext,useContext,Children,cloneElement,isValidElement,type ReactNode,type ReactElement} from 'react'
import type {getWorkspace} from '@/app/actions/admin'
import type {Result} from '@/lib/types'
export type Data=Extract<Awaited<ReturnType<typeof getWorkspace>>,{ok:true}>['data']
/** `quiet`: the caller gives its own feedback (a toast), so the page's status line stays as it is. */
export type Run=(fn:()=>Promise<Result<unknown>>,message?:string,o?:{quiet?:boolean})=>Promise<boolean>
export const AdminContext=createContext<{d:Data;owner:boolean;run:Run;confirm:(title:string,label:string,fn:()=>Promise<unknown>)=>void}>(null!)
export const useAdmin=()=>useContext(AdminContext)
export const values=(form:HTMLFormElement)=>Object.fromEntries(Array.from(new FormData(form)).map(([k,v])=>[k,String(v)]))
export function Field({label,value='',type='text',required=false,wide=false}:{label:string;value?:string;type?:string;required?:boolean;wide?:boolean}){return <label>{label}{type==='area'?<textarea name={label} defaultValue={value} required={required} className={wide?'measure':undefined}/>:<input name={label} type={type} step={type==='number'?'0.01':undefined} min={type==='number'?0:undefined} defaultValue={value} required={required}/>}</label>}
/** F-030 — price input with a visible `£` prefix (A05, A08). Stored as pence by the caller. */
export function MoneyField({label,value}:{label:string;value?:string}){return <label>{label}<span className="money"><span aria-hidden>£</span><input name={label} type="number" min="0.01" step="0.01" inputMode="decimal" placeholder="[PRICE]" defaultValue={value}/></span></label>}
/** F-026 — tables become labelled cards below 768 px (no horizontal scroll at 360 px). */
export function Table({cols,children}:{cols:string[];children:ReactNode}){
  const rows=Children.toArray(children).map(tr=>isValidElement(tr)?cloneElement(tr as ReactElement<{children?:ReactNode}>,undefined,Children.toArray((tr as ReactElement<{children?:ReactNode}>).props.children).map((td,i)=>isValidElement(td)?cloneElement(td as ReactElement<Record<string,unknown>>,{'data-label':cols[i]||undefined}):td)):tr)
  return <div className="table-wrap"><table className="cards"><thead><tr>{cols.map((s,i)=><th key={i}>{s}</th>)}</tr></thead><tbody>{rows}</tbody></table></div>
}
export const statuses:Record<string,string>={draft:'Draft',published:'Published',archived:'Archived',processing:'Processing',approved:'Approved',failed:'Failed — retry',none:'No transcript yet'}
export const ts=(s:string)=>s==='draft'?'Ready to review':statuses[s]
