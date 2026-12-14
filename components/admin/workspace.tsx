'use client'
import {useState,useEffect,useRef,type ReactNode} from 'react'
import Link from 'next/link'
import useSWR,{mutate as invalidate} from 'swr'
import {getWorkspace,getDashboardStats} from '@/app/actions/admin'
import {read} from '@/lib/client'
import {SESSION_ENDED,TEAM_ONLY} from '@/lib/staff-session'
import {useRole} from '../shell'
import {Failure,Dialog,Missing,SkeletonRow} from '../states'
import {Action,Plain} from '../editorial'
import {AdminContext,type Run} from './shared'
import {AudioAdmin,Transcripts} from './audio'
import {CourseAdmin,TierAdmin} from './courses'
import {Members,Team,Activity} from './people'
import {Settings} from './settings'
import {Images} from './images'
import {SiteText} from './site-text'
import {canEditImages} from '@/lib/image-upload'
import {TextSizePrompt,TextSizeButton} from './text-size'
import {Messages} from './messages'
import {useTextSize} from '../hooks'
import {Avatar} from '../profile'
import {Dashboard} from './dashboard'
import {LayoutDashboard,MessagesSquare,AudioLines,Layers3,FileText,Coins,Users,CalendarDays,UserCog,Settings as SettingsIcon,History,Menu,X,Images as ImagesIcon,Type} from 'lucide-react'
const sections:Record<string,string>={'':'Dashboard',messages:'Messages',audio:'Free audio',courses:'Courses',transcripts:'Transcripts',tiers:'Tiers & prices',members:'Members',images:'Images',text:'Site text',coaching:'Coaching settings',settings:'Site settings',team:'Team',activity:'Activity'}
const assistantAreas=['','messages','audio','courses','transcripts','members','coaching','text',...(canEditImages('assistant')?['images']:[])]
// D20 — the menu is grouped, with an icon per area.
const groups:[string,string[]][]=[['Overview',['','messages']],['Content',['audio','courses','transcripts','tiers','images']],['People',['members','coaching','team']],['Site',['text','settings','activity']]]
const icons:Record<string,typeof LayoutDashboard>={'':LayoutDashboard,messages:MessagesSquare,audio:AudioLines,courses:Layers3,transcripts:FileText,tiers:Coins,images:ImagesIcon,text:Type,members:Users,coaching:CalendarDays,team:UserCog,settings:SettingsIcon,activity:History}

export function Workspace({parts}:{parts:string[]}){
  const [area='',item]=parts,role=useRole(),owner=role==='owner',staff=owner||role==='assistant'
  const {size}=useTextSize(),[askSize,setAskSize]=useState(false)
  // PLAN.md Sprint 3.2 — admin navigation sheet on phones; focus returns to the menu button on close.
  const [navOpen,setNavOpen]=useState(false),navButton=useRef<HTMLButtonElement>(null)
  const closeNav=()=>{setNavOpen(false);requestAnimationFrame(()=>navButton.current?.focus())}
  const [msg,M]=useState(''),[busy,B]=useState(false),[confirm,C]=useState<{title:string;label:string;fn:()=>Promise<unknown>}|null>(null)
  const allowed=owner||assistantAreas.includes(area)
  const {data,error,mutate}=useSWR(staff&&allowed?['admin-data',role,area,item]:null,()=>Promise.all([read(getWorkspace()),read(getDashboardStats())]))
  // UX only — proxy.ts (D8) is the request-time gate and every action re-checks the role from the database (Sprint 5.4).
  if(!staff)return <div className="welcome section"><h2>{TEAM_ONLY}</h2><Action href="/">Go to the website</Action></div>
  if(!allowed)return <div className="welcome section"><h2>{TEAM_ONLY}</h2><Action href="/admin">Dashboard</Action></div>
  if(!(area in sections))return <Missing/>
  // D14 — new-message count beside Messages in the admin menu.
  const unread=data?.[0].messages.filter(m=>m.status==='new').length??0
  const me=data?.[0].me
  // One list of areas, rendered in the desktop sidebar and in the phone sheet. `pick` runs when a link is followed.
  const areas=(pick?:()=>void)=><>{groups.map(([g,keys])=>{const ks=keys.filter(k=>owner||assistantAreas.includes(k));return ks.length?<div className="admin-group" key={g}><small className="admin-group-label">{g}</small>
      {ks.map(k=>{const I=icons[k];return <Link aria-current={area===k?'page':undefined} className={area===k?'current':''} href={k?'/admin/'+k:'/admin'} key={k} onClick={pick}><I aria-hidden/>{sections[k]}{k==='messages'&&unread>0&&<span className="nav-count" aria-label={`${unread} new`}>{unread}</span>}</Link>})}</div>:null})}</>
  const shell=(body:ReactNode)=><div className="admin-layout"><aside className="admin-side">
    {me&&<div className="admin-me"><Avatar name={me} size={40}/><div><b><Plain s={me}/></b><small>{owner?'Owner':'Assistant'}</small></div></div>}
    {/* Phones only (CSS): the sidebar list is hidden and this button opens the sheet. */}
    <button ref={navButton} type="button" className="outline admin-nav-button" aria-haspopup="dialog" aria-expanded={navOpen} onClick={()=>setNavOpen(true)}><Menu aria-hidden size={18}/>Menu · {sections[area]}</button>
    <nav aria-label="Admin">{areas()}<TextSizeButton open={()=>setAskSize(true)}/></nav>
    {navOpen&&<AdminNavSheet close={closeNav}><nav aria-label="Admin">{areas(()=>setNavOpen(false))}<TextSizeButton open={()=>{setNavOpen(false);setAskSize(true)}}/></nav></AdminNavSheet>}
  </aside><section className="admin-main">{body}</section></div>
  // D40 — the staff session ran past its time box: offer sign-in, coming back to this page.
  if(error?.message===SESSION_ENDED)return <div className="welcome section"><h2>{SESSION_ENDED}</h2><Action href={'/sign-in?ended=1&next='+encodeURIComponent('/admin'+(area?'/'+area:'')+(item?'/'+item:''))}>Sign in</Action></div>
  if(error)return shell(<Failure retry={mutate} detail={error instanceof Error?error.message:undefined}/>)
  if(!data)return shell(<><small className="eyebrow">{owner?'Owner':'Assistant'} · {sections[area]}</small><SkeletonRow rows={6}/></>)
  const [d,stats]=data
  const run:Run=async(fn,m='Saved.')=>{B(true);const r=await fn();B(false);M(r.ok?m:r.error==='forbidden'&&r.fieldErrors?`Only the owner can change: ${Object.keys(r.fieldErrors).join(', ')}.`:r.error);if(r.ok)await invalidate(()=>true);return r.ok}
  // F-018 — greeting uses the signed-in staff member's name.
  const h=new Date().getHours(),greeting=`Good ${h<12?'morning':h<18?'afternoon':'evening'}, ${d.me||'[name]'}.`
  return <AdminContext.Provider value={{d,owner,run,confirm:(title,label,fn)=>C({title,label,fn})}}>
    {shell(<>{area!==''&&<><small className="eyebrow">{owner?'Owner':'Assistant'} · {sections[area]}</small><h1>{sections[area]}</h1></>}
      <div key={area+'-'+item}>{area===''?<Dashboard stats={stats as Record<string,number>} greeting={greeting}/>:area==='messages'?<Messages id={item}/>:area==='audio'?<AudioAdmin id={item}/>:area==='courses'?<CourseAdmin id={item}/>:area==='transcripts'?<Transcripts id={item}/>:area==='tiers'?<TierAdmin/>:area==='members'?<Members/>:area==='team'?<Team/>:area==='activity'?<Activity/>:area==='images'?<Images section={item}/>:area==='text'?<SiteText page={item}/>:<Settings coaching={area==='coaching'}/>}</div>
      <p className="status" role="status">{busy?'Saving…':msg}</p></>)}
    {/* D13 — ask once, on the first admin visit; the sidebar control reopens it. */}
    {(askSize||size===null)&&<TextSizePrompt close={()=>setAskSize(false)}/>}
    {confirm&&<Dialog title={confirm.title} close={()=>C(null)}><button className="pill" onClick={()=>{const f=confirm.fn;C(null);void f()}}>{confirm.label}</button></Dialog>}
  </AdminContext.Provider>
}

/** PLAN.md Sprint 3.2 — admin navigation sheet on phones. A modal <dialog> (showModal) keeps keyboard focus
 *  inside it and makes the page behind inert; Escape, the close button and a tap outside all close it. */
function AdminNavSheet({close,children}:{close:()=>void;children:ReactNode}){
  const ref=useRef<HTMLDialogElement>(null)
  useEffect(()=>{const d=ref.current;d?.showModal();return()=>{if(d?.open)d.close()}},[])
  const outside=(e:React.MouseEvent<HTMLDialogElement>)=>{const r=e.currentTarget.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close()}
  return <dialog ref={ref} className="dialog admin-sheet" aria-label="Menu" onCancel={e=>{e.preventDefault();close()}} onClick={outside}>
    <div className="admin-sheet-top"><small className="eyebrow">Menu</small><button type="button" className="icon" aria-label="Close menu" onClick={close}><X aria-hidden/></button></div>
    {children}
  </dialog>
}
