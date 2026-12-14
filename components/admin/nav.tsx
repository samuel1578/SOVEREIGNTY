'use client'
// D20 / D52 — one list of admin areas, shared by the desktop sidebar, the admin hamburger (phones and tablets)
// and the dashboard's navigation cards.
import Link from 'next/link'
import {LayoutDashboard,MessagesSquare,AudioLines,Layers3,FileText,Coins,Users,CalendarDays,UserCog,Settings as SettingsIcon,History,Images as ImagesIcon,Type,CircleUserRound} from 'lucide-react'
import {canEditImages} from '@/lib/image-upload'

export const sections:Record<string,string>={'':'Dashboard',messages:'Messages',audio:'Free audio',courses:'Courses',transcripts:'Transcripts',tiers:'Tiers & prices',members:'Members',images:'Images',text:'Site text',coaching:'Coaching settings',settings:'Site settings',team:'Team',activity:'Activity',profile:'My profile'}
export const assistantAreas=['','messages','audio','courses','transcripts','members','coaching','text','profile',...(canEditImages('assistant')?['images']:[])]
export const groups:[string,string[]][]=[['Overview',['','messages']],['Content',['audio','courses','transcripts','tiers','images']],['People',['members','coaching','team']],['Site',['text','settings','activity']],['You',['profile']]]
export const icons:Record<string,typeof LayoutDashboard>={'':LayoutDashboard,messages:MessagesSquare,audio:AudioLines,courses:Layers3,transcripts:FileText,tiers:Coins,images:ImagesIcon,text:Type,members:Users,coaching:CalendarDays,team:UserCog,settings:SettingsIcon,activity:History,profile:CircleUserRound}
/** What each area is for, in one line (dashboard navigation cards). */
export const blurbs:Record<string,string>={messages:'Read and answer contact messages',audio:'Upload and publish free audio',courses:'Modules and lessons in each tier',transcripts:'Check transcripts before they go public',tiers:'Tier names and prices',members:'Who has joined and what they own',images:'Photos across the website',text:'Change the words on each page',coaching:'Booking link and session details',settings:'Contact email, social links, SEO',team:'Who can use admin',activity:'Everything the team changed',profile:'Your name and profile photo'}

export const areaHref=(k:string)=>k?'/admin/'+k:'/admin'
export const canSee=(owner:boolean,k:string)=>owner||assistantAreas.includes(k)
/** The current admin area from a path such as /admin/text/home → 'text'. */
export const areaOf=(path:string)=>path.split('/')[2]??''

/** The grouped admin links. `pick` runs when a link is followed (closes a menu). */
export function AdminLinks({area,owner,unread=0,pick}:{area:string;owner:boolean;unread?:number;pick?:()=>void}){
  return <>{groups.map(([g,keys])=>{const ks=keys.filter(k=>canSee(owner,k));return ks.length?<div className="admin-group" key={g}><small className="admin-group-label">{g}</small>
    {ks.map(k=>{const I=icons[k];return <Link aria-current={area===k?'page':undefined} className={area===k?'current':''} href={areaHref(k)} key={k} onClick={pick}><I aria-hidden/>{sections[k]}{k==='messages'&&unread>0&&<span className="nav-count" aria-label={`${unread} new`}>{unread}</span>}</Link>})}</div>:null})}</>
}

/** Text size lives in Workspace state; the hamburger asks for it with this event. */
export const TEXT_SIZE_EVENT='rts-admin-text-size'
