'use client'
import {useState,useEffect,type ReactNode} from 'react'
import useSWR,{mutate as invalidate} from 'swr'
import {getWorkspace,getDashboardStats} from '@/app/actions/admin'
import {read} from '@/lib/client'
import {SESSION_ENDED,TEAM_ONLY} from '@/lib/staff-session'
import {useRole} from '../shell'
import {Failure,Dialog,Missing,SkeletonRow} from '../states'
import {Action,Plain} from '../editorial'
import {AdminContext,type Run} from './shared'
import {AudioAdmin,Transcripts} from './audio'
import {Courses,TierAdmin} from './courses'
import {Members,Team,Activity} from './people'
import {Settings} from './settings'
import {Images} from './images'
import {SiteText} from './site-text'
import {sections,AdminLinks,canSee,TEXT_SIZE_EVENT} from './nav'
import {TextSizePrompt,TextSizeButton} from './text-size'
import {Messages} from './messages'
import {useTextSize} from '../hooks'
import {Avatar} from '../profile'
import {Dashboard} from './dashboard'
import {Toasts} from './toast'
import {MyProfile} from './my-profile'
import {SignOutForm} from '../sign-out'
import {LogOut} from 'lucide-react'
export function Workspace({parts}:{parts:string[]}){
  const [area='',item,sub]=parts,role=useRole(),owner=role==='owner',staff=owner||role==='assistant'
  const {size}=useTextSize(),[askSize,setAskSize]=useState(false)
  // D52 — below 1024px the site hamburger carries the admin menu; it asks for the text size with an event.
  useEffect(()=>{const f=()=>setAskSize(true);window.addEventListener(TEXT_SIZE_EVENT,f);return()=>window.removeEventListener(TEXT_SIZE_EVENT,f)},[])
  const [msg,M]=useState(''),[busy,B]=useState(false),[confirm,C]=useState<{title:string;label:string;fn:()=>Promise<unknown>}|null>(null)
  const allowed=canSee(owner,area)
  // D54 — the workspace reads the content lists only for the areas that show them (lib/services/admin.ts); Courses
  // reads per route in its own screens.
  const {data,error,mutate}=useSWR(staff&&allowed?['admin-data',role,area,item]:null,()=>Promise.all([read(getWorkspace(area)),read(getDashboardStats())]))
  // UX only — proxy.ts (D8) is the request-time gate and every action re-checks the role from the database (Sprint 5.4).
  if(!staff)return <div className="welcome section"><h2>{TEAM_ONLY}</h2><Action href="/">Go to the website</Action></div>
  if(!allowed)return <div className="welcome section"><h2>{TEAM_ONLY}</h2><Action href="/admin">Dashboard</Action></div>
  if(!(area in sections))return <Missing/>
  // D14 — new-message count beside Messages in the admin menu.
  const unread=data?.[0].messages.filter(m=>m.status==='new').length??0
  const me=data?.[0].me
  const shell=(body:ReactNode)=><div className="admin-layout"><aside className="admin-side">
    {me&&<div className="admin-me"><Avatar name={me} size={40}/><div><b><Plain s={me}/></b><small>{owner?'Owner':'Assistant'}</small></div></div>}
    {/* Desktop only (CSS); phones and tablets use the admin hamburger in the header. */}
    <nav aria-label="Admin"><AdminLinks area={area} owner={owner} unread={unread}/><TextSizeButton open={()=>setAskSize(true)}/><SignOutForm className="text-size-button" icon={<LogOut aria-hidden size={20}/>}/></nav>
  </aside><section className="admin-main">{body}</section></div>
  // D40 — the staff session ran past its time box: offer sign-in, coming back to this page.
  if(error?.message===SESSION_ENDED)return <div className="welcome section"><h2>{SESSION_ENDED}</h2><Action href={'/sign-in?ended=1&next='+encodeURIComponent('/admin'+(area?'/'+area:'')+(item?'/'+item:'')+(sub?'/'+sub:''))}>Sign in</Action></div>
  if(error)return shell(<Failure retry={mutate} detail={error instanceof Error?error.message:undefined}/>)
  if(!data)return shell(<><small className="eyebrow">{owner?'Owner':'Assistant'} · {sections[area]}</small><SkeletonRow rows={6}/></>)
  const [d,stats]=data
  const run:Run=async(fn,m='Saved.',o={})=>{if(!o.quiet)B(true);const r=await fn();if(!o.quiet){B(false);M(r.ok?m:r.error==='forbidden'&&r.fieldErrors?`Only the owner can change: ${Object.keys(r.fieldErrors).join(', ')}.`:r.error)}if(r.ok)await invalidate(()=>true);return r.ok}
  // F-018 — greeting uses the signed-in staff member's name.
  const h=new Date().getHours(),greeting=`Good ${h<12?'morning':h<18?'afternoon':'evening'}, ${d.me||'[name]'}.`
  return <Toasts><AdminContext.Provider value={{d,owner,run,confirm:(title,label,fn)=>C({title,label,fn})}}>
    {shell(<>{area!==''&&<><small className="eyebrow">{owner?'Owner':'Assistant'} · {sections[area]}</small><h1>{sections[area]}</h1></>}
      <div key={area+'-'+item+'-'+(sub??'')}>{area===''?<Dashboard stats={stats as Record<string,number>} greeting={greeting}/>:area==='messages'?<Messages id={item}/>:area==='audio'?<AudioAdmin id={item}/>:area==='courses'?<Courses tier={item} module={sub}/>:area==='transcripts'?<Transcripts id={item}/>:area==='tiers'?<TierAdmin/>:area==='members'?<Members/>:area==='team'?<Team/>:area==='activity'?<Activity/>:area==='images'?<Images section={item}/>:area==='text'?<SiteText page={item}/>:area==='profile'?<MyProfile/>:<Settings coaching={area==='coaching'}/>}</div>
      <p className="status" role="status">{busy?'Saving…':msg}</p></>)}
    {/* D13 — ask once, on the first admin visit; the sidebar control reopens it. */}
    {(askSize||size===null)&&<TextSizePrompt close={()=>setAskSize(false)}/>}
    {confirm&&<Dialog title={confirm.title} close={()=>C(null)}><button className="pill" onClick={()=>{const f=confirm.fn;C(null);void f()}}>{confirm.label}</button></Dialog>}
  </AdminContext.Provider></Toasts>
}
