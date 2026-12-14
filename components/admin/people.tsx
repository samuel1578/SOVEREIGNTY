'use client'
import {useState} from 'react'
import useSWRInfinite from 'swr/infinite'
import {read} from '@/lib/client'
import type {ActivityFilters,ActivityPage} from '@/lib/activity-page'
import * as api from '@/app/actions/admin'
import {Plain} from '../editorial'
import {Dialog,Failure,SkeletonRow} from '../states'
import {Field,Table,values,useAdmin} from './shared'
import {Avatar} from '../profile'
import type {MemberProfile} from '@/lib/types'

/** A06 — sign-up answers (onboarding) for one member. Read-only for owner and assistant. */
function Profile({p,close}:{p:MemberProfile;close:()=>void}){
  const o=p.onboarding
  const rows:[string,string|undefined][]=o?[['Preferred name',o.preferredName],['Based in',o.country],['Age range',o.ageRange],['What brought them here',o.broughtYou],...(o.reasons?.length?[['Earlier answer (preset options)',o.reasons.join(', ')] as [string,string]]:[]),['Reflective practice',o.practice],['Heard about us',o.heardFrom],['Notes',o.notes],['Product emails',o.marketing?'Yes':'No']]:[]
  return <Dialog title="Member profile" close={close}>
    <div className="profile-head"><Avatar src={p.avatarUrl} name={p.name} size={72}/><div><b><Plain s={p.name}/></b><p className="fine">{p.email} · Joined {p.joinedAt}</p></div></div>
    {o?<dl className="profile-answers">{rows.map(([k,v])=><div key={k}><dt>{k}</dt><dd style={{whiteSpace:'pre-wrap'}}>{v||'—'}</dd></div>)}</dl>:<p>No sign-up answers on file.</p>}
  </Dialog>
}
export function Members(){const {d,owner,run,confirm}=useAdmin(),[q,Q]=useState(''),[who,W]=useState(''),[mode,setMode]=useState<'give'|'remove'>('give'),[tier,T]=useState('tier-1'),[view,V]=useState(''),[now]=useState(()=>Date.now());
// Progress across published lessons in the member's tiers (mock store; F-006).
const progress=(id:string)=>{const ls=d.lessons.filter(l=>l.status==='published'&&(d.access[id]||[]).includes(l.tierId)),total=ls.reduce((n,l)=>n+l.durationSeconds,0);return total?Math.round(ls.reduce((n,l)=>n+Math.min(l.durationSeconds,d.progress[`${id}:${l.id}`]||0),0)/total*100)+'%':'—'};const members=d.people.filter(p=>p.role==='member'&&(p.name+p.email).toLowerCase().includes(q.toLowerCase())),p=d.people.find(p=>p.id===who);const all=d.people.filter(p=>p.role==='member');return <><div className="tiles member-tiles">{([['All members',all.length],['Own at least one tier',all.filter(p=>(d.access[p.id]||[]).length).length],['Joined in the last 30 days',all.filter(p=>now-new Date(p.joinedAt).getTime()<30*86_400_000).length]] as const).map(([l,n])=><div className="tile" key={l}><small>{l}</small><b>{n}</b></div>)}</div><input className="list-search" aria-label="Search by name or email" placeholder="Search by name or email" value={q} onChange={e=>Q(e.target.value)}/>{!owner&&<p>You can view members. Only the owner can change access.</p>}{members.length?<Table cols={['Member','Tiers','Progress','Joined','']}>{members.map(p=><tr key={p.id}><td><span className="member-name"><Avatar src={p.avatarUrl} name={p.name} size={36}/><span><Plain s={p.name}/><small className="member-email">{p.email}</small></span></span></td><td>{(d.access[p.id]||[]).length?(d.access[p.id]||[]).map(k=>{const t=d.tiers.find(t=>t.id===k);return t?<span key={k} className="tier-chip" data-tier={t.theme}>{t.label}</span>:null}):<span className="fine">Free listener</span>}</td><td>{progress(p.id)==='—'?'—':<span className="mini-progress"><span className="mini-progress-bar" aria-hidden><i style={{width:progress(p.id)}}/></span>{progress(p.id)}</span>}</td><td>{new Date(p.joinedAt).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})}</td><td><div className="actions"><button className="textlink" onClick={()=>V(p.id)}>View profile</button>{owner&&<><button className="textlink" onClick={()=>{setMode('give');W(p.id)}}>Give access to a tier</button><button className="textlink" onClick={()=>{setMode('remove');T((d.access[p.id]||[])[0]||'tier-1');W(p.id)}}>Remove access</button></>}</div></td></tr>)}</Table>:<p>No members yet. They&apos;ll appear here after their first purchase.</p>}{view&&d.people.find(x=>x.id===view)&&<Profile p={d.people.find(x=>x.id===view)!} close={()=>V('')}/>}{p&&<Dialog title={mode==='give'?'Give access to a tier':'Remove access'} close={()=>W('')}><p><Plain s={p.name}/></p><select aria-label="Tiers owned" value={tier} onChange={e=>T(e.target.value)}>{d.tiers.filter(t=>mode==='give'?!d.access[p.id]?.includes(t.id):d.access[p.id]?.includes(t.id)).map(t=><option key={t.id} value={t.id}>{t.label}</option>)}</select><button className="pill" onClick={()=>{const name=d.tiers.find(t=>t.id===tier)!.label;W('');confirm(mode==='remove'?`Remove ${p.name}'s access to ${name}? They will no longer be able to listen.`:`Give ${p.name} lifetime access to ${name}?`,mode==='remove'?'Remove access':'Give access to a tier',()=>run(()=>mode==='remove'?api.removeAccess(p.id,tier):api.grantAccess(p.id,tier)))}}>{mode==='remove'?'Remove access':'Give access to a tier'}</button></Dialog>}</>}
export function Team(){const {d,run,confirm}=useAdmin(),[invite,I]=useState(false);return <><button className="pill" onClick={()=>I(true)}>Invite an assistant</button><Table cols={['Name','Email','Role','Added','']}>{d.people.filter(p=>p.role==='assistant'||p.role==='owner').map(p=><tr key={p.id}><td><Plain s={p.name}/></td><td>{p.email}</td><td>{p.role==='owner'?'Owner':'Assistant'}</td><td>{p.joinedAt}</td><td>{p.role==='assistant'&&<button onClick={()=>confirm(`Remove ${p.name}? They will lose admin access immediately.`,'Remove access',()=>run(()=>api.removeStaff(p.id)))}>Remove access</button>}</td></tr>)}</Table><p>Can upload and edit audio and lessons, review transcripts and manage coaching settings. Cannot publish, change prices, change member access or edit site pages.</p>{invite&&<Dialog title="Invite an assistant" close={()=>I(false)}><form className="form-stack" onSubmit={async e=>{e.preventDefault();const v=values(e.currentTarget);if(await run(()=>api.inviteAssistant(v.Name,v.Email)))I(false)}}><Field label="Name" required/><Field label="Email" type="email" required/><button className="pill">Send invite</button></form></Dialog>}</>}
/** Words the app gives each audit row (lib/backend/people.ts `what`), offered in the What filter before any page loads. */
const ACTIONS=['Created','Saved','Status','Order','Transcript','Price','Access','Team','Delete permanently']
/** Admin → Activity: keyset pages of 25 (lib/activity-page.ts), newest first, with "Load more". Filters go to the server. */
export function Activity(){
  const {d}=useAdmin(),[f,setF]=useState<ActivityFilters>({})
  const key=JSON.stringify(f),set=(k:keyof ActivityFilters)=>(v:string)=>setF(o=>({...o,[k]:v||undefined}))
  const getKey=(i:number,prev:ActivityPage|null)=>prev&&!prev.next?null:['admin-activity',key,i===0?null:prev!.next] as const
  const {data,error,size,setSize,mutate,isValidating}=useSWRInfinite(getKey,([,fs,cursor])=>read(api.listActivity({...JSON.parse(fs) as ActivityFilters,...(cursor?{cursor}:{})})),{revalidateFirstPage:false,revalidateOnFocus:false})
  const rows=(data??[]).flatMap(p=>p.rows),last=data?.[data.length-1],more=!!last?.next
  const loadingMore=!!data&&size>data.length&&!error
  const filtered=Object.values(f).some(Boolean)
  const who=[...new Set([...d.people.filter(p=>p.role==='owner'||p.role==='assistant').map(p=>p.name||p.email),'System','Former team member',...rows.map(a=>a.actorName)])]
  const what=[...new Set([...ACTIONS,...rows.map(a=>a.action)])]
  const filters=<div className="filters">
    <select aria-label="Who" value={f.who??''} onChange={e=>set('who')(e.target.value)}><option value="">Who</option>{who.map(v=><option key={v}>{v}</option>)}</select>
    <select aria-label="What" value={f.what??''} onChange={e=>set('what')(e.target.value)}><option value="">What</option>{what.map(v=><option key={v}>{v}</option>)}</select>
    <label className="inline-field">From<input type="date" value={f.from??''} max={f.to} onChange={e=>set('from')(e.target.value)}/></label>
    <label className="inline-field">To<input type="date" value={f.to??''} min={f.from} onChange={e=>set('to')(e.target.value)}/></label>
    {filtered&&<button type="button" className="textlink" onClick={()=>setF({})}>Clear filters</button>}
  </div>
  if(!data&&error)return <>{filters}<Failure retry={()=>void mutate()} detail={error instanceof Error?error.message:undefined}/></>
  if(!data)return <>{filters}<SkeletonRow rows={6}/></>
  return <>{filters}
    {rows.length?<Table cols={['When','Who','What','Item']}>{rows.map(a=><tr key={a.id}><td><time dateTime={a.createdAt}>{new Date(a.createdAt).toLocaleString('en-GB',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})}</time></td><td><Plain s={a.actorName}/></td><td>{a.action}</td><td>{a.target}</td></tr>)}</Table>
      :filtered?<div className="empty-state"><p>No activity matches these filters.</p><button type="button" className="outline" onClick={()=>setF({})}>Clear filters</button></div>
      :<div className="empty-state"><p>No activity yet. Changes the team makes in admin will appear here.</p></div>}
    {error&&<div className="activity-error" role="alert"><p>Couldn&apos;t load more activity. {error instanceof Error?error.message:''}</p><button type="button" className="outline" onClick={()=>void mutate()}>Try again</button></div>}
    {more&&!error&&<div className="filters"><button type="button" className="outline" disabled={loadingMore} aria-busy={loadingMore} onClick={()=>void setSize(size+1)}>{loadingMore?'Loading…':'Load more'}</button></div>}
    <p className="status" role="status">{loadingMore||isValidating&&!rows.length?'Loading…':rows.length?`Showing ${rows.length} ${rows.length===1?'entry':'entries'}${more?'':' · that’s everything'}`:''}</p>
  </>
}
