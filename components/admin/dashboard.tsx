'use client'
// Admin dashboard (D52, design option B): greeting with one main action, a band of four numbers, the charts on the
// left, a side rail with what needs you, quick actions and recent activity, then a card for every admin area.
// Numbers the site can't count yet say so.
import {useState} from 'react'
import Link from 'next/link'
import {Plus,ArrowRight} from 'lucide-react'
import {Plain} from '../editorial'
import {useAdmin} from './shared'
import {AreaChart,Bars} from './charts'
import {groups,icons,sections,blurbs,areaHref,canSee} from './nav'
import type {ActivityEntry} from '@/lib/types'

const DAY=86_400_000
/** Monday-start week buckets for the last `n` weeks. */
function weeks(n:number){const now=new Date(),start=new Date(now.getFullYear(),now.getMonth(),now.getDate()-((now.getDay()+6)%7));return Array.from({length:n},(_,i)=>new Date(start.getTime()-(n-1-i)*7*DAY))}
const short=(d:Date)=>d.toLocaleDateString('en-GB',{day:'numeric',month:'short'})
const dayDiff=(iso:string)=>{const d=new Date(iso),t=new Date();return Math.round((new Date(t.getFullYear(),t.getMonth(),t.getDate()).getTime()-new Date(d.getFullYear(),d.getMonth(),d.getDate()).getTime())/DAY)}
const dayLabel=(iso:string)=>{const n=dayDiff(iso);return n===0?'today':n===1?'yesterday':new Date(iso).toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'})}
/** Time for today, the weekday this week, else the date. */
const when=(iso:string)=>{const n=dayDiff(iso),d=new Date(iso);return n===0?d.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'}):n<7?d.toLocaleDateString('en-GB',{weekday:'short'}):d.toLocaleDateString('en-GB',{day:'numeric',month:'short'})}

/** One plain sentence for an activity entry ("Ama published Tier 1", "System changed access"). Generic targets
 *  that only repeat the kind of change ("Access", "Team", "Price") are left out. */
export function sentence(a:Pick<ActivityEntry,'actorName'|'action'|'target'>){
  const verbs:Record<string,[string,string?]>={Price:['changed a price','for'],Access:['changed member access'],Team:['changed the team'],Created:['created'],'Delete permanently':['deleted'],Status:['changed the status of'],Order:['reordered'],Transcript:['updated the transcript for'],Saved:['saved']}
  const [verb,joiner]=verbs[a.action]??[a.action.toLowerCase()],generic=['Access','Team','Price','Settings'].includes(a.target)&&!['Created','Saved','Delete permanently'].includes(a.action)
  return {who:a.actorName,verb:generic||!a.target?verb:joiner?`${verb} ${joiner}`:verb,what:generic?'':a.target}
}

export function Dashboard({stats,greeting}:{stats:Record<string,number>;greeting:string}){
  const {d,owner}=useAdmin(),[now]=useState(()=>Date.now())
  const unread=d.messages.filter(m=>m.status==='new').length
  const items=[...d.audio,...d.lessons],review=items.filter(x=>x.transcriptStatus==='draft').length,failed=items.filter(x=>x.transcriptStatus==='failed').length
  const members=d.people.filter(p=>p.role==='member'),w=weeks(12)
  const perWeek=w.map((s,i)=>({label:short(s),value:members.filter(p=>{const t=new Date(p.joinedAt).getTime();return t>=s.getTime()&&(i===w.length-1||t<w[i+1].getTime())}).length}))
  const thisMonth=members.filter(p=>now-new Date(p.joinedAt).getTime()<30*DAY).length
  const owners=d.tiers.map(t=>({label:t.label,value:members.filter(p=>(d.access[p.id]||[]).includes(t.id)).length}))
  const pub=(xs:{status:string}[])=>xs.filter(x=>x.status==='published').length
  const memberCount=stats.Members??members.length
  const needs:[number,string,string][]=([[unread,unread===1?'new message':'new messages','/admin/messages'],[review,review===1?'transcript to review':'transcripts to review','/admin/transcripts'],[failed,failed===1?'transcript failed':'transcripts failed','/admin/transcripts']] as [number,string,string][]).filter(([n])=>n>0)
  const waiting=needs.length
  const today=new Date(now).toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'})
  const band:[number|string,string][]=[
    [memberCount,memberCount===1?'member':'members'],
    owner?[stats['Tier purchases (30 days)']??0,'purchases (30 days)']:[pub(d.audio),'free audio live'],
    [pub(d.lessons),'lessons live'],
    [unread,unread===1?'new message':'new messages'],
  ]
  // What each navigation card shows under its blurb: a live count or status where the area has one.
  const meta:Record<string,[string,'ok'|'wa'|'no'|'']>={
    messages:[unread?`${unread} new`:'Inbox clear',unread?'wa':'ok'],
    audio:[`${pub(d.audio)} of ${d.audio.length} published`,''],
    courses:[`${pub(d.lessons)} of ${d.lessons.length} lessons live`,''],
    transcripts:failed?[`${failed} failed`,'no']:review?[`${review} to review`,'wa']:['All up to date','ok'],
    tiers:[`${d.tiers.length} tiers`,''],
    members:[`${memberCount} ${memberCount===1?'member':'members'}`,''],
    coaching:d.coaching.calLink?['Bookings open','ok']:['Booking link not set','wa'],
  }
  const recent=d.activity.slice(0,5)
  return <div className="dash">
    <header className="dash-head">
      <div>
        <small className="eyebrow">{owner?'Owner':'Assistant'} · Dashboard</small>
        <h1><Plain s={greeting}/></h1>
        <p className="dash-sub">{today} · {waiting?`${waiting} ${waiting===1?'thing needs':'things need'} you`:'nothing needs you today'}</p>
      </div>
      <Link className="pill plain" href="/admin/audio"><Plus aria-hidden size={18}/>Upload audio</Link>
    </header>

    <section className="dash-band" aria-label="At a glance">
      {band.map(([n,label])=><div key={label}><b>{n}</b><span>{label}</span></div>)}
    </section>

    <div className="dash-grid">
      <div className="dash-main">
        <section className="chart-card" aria-labelledby="chart-members">
          <div className="dash-card-head"><h2 id="chart-members">New members</h2><small>{thisMonth?`${thisMonth} in the last 30 days`:'Per week, last 12 weeks'}</small></div>
          <AreaChart data={perWeek} unit="new members" title="New members per week"/>
        </section>
        <section className="chart-card" aria-labelledby="chart-tiers">
          <div className="dash-card-head"><h2 id="chart-tiers">Members per tier</h2><small>Everyone who owns each tier</small></div>
          <Bars rows={owners}/>
          {owner&&<small className="dash-later">Revenue appears here once payments are live.</small>}
        </section>
      </div>

      <aside className="dash-rail" aria-label="Today">
        <section aria-labelledby="rail-needs">
          <h2 className="rail-h" id="rail-needs">Needs you</h2>
          {waiting?<ul className="rail-needs">{needs.map(([n,label,href])=><li key={label}><Link className="plain" href={href}><b>{n}</b>{label}<ArrowRight aria-hidden size={16}/></Link></li>)}</ul>
            :<p className="rail-clear"><span className="st ok" aria-hidden/>All clear. Inbox and transcripts are up to date.</p>}
        </section>
        <section aria-labelledby="rail-quick">
          <h2 className="rail-h" id="rail-quick">Quick actions</h2>
          <ul className="rail-links">
            <li><Link className="plain" href="/admin/courses">Add a lesson<ArrowRight aria-hidden size={16}/></Link></li>
            <li><Link className="plain" href="/admin/text">Edit site text<ArrowRight aria-hidden size={16}/></Link></li>
            <li><Link className="plain" href="/admin/coaching">Coaching settings<ArrowRight aria-hidden size={16}/></Link></li>
          </ul>
        </section>
        <section aria-labelledby="rail-recent">
          <h2 className="rail-h" id="rail-recent">Recent activity</h2>
          {recent.length?<ol className="rail-recent">{recent.map(a=>{const s=sentence(a);return <li key={a.id}>
            <time dateTime={a.createdAt} title={dayLabel(a.createdAt)}>{when(a.createdAt)}</time>
            <span><b><Plain s={s.who}/></b> {s.verb}{s.what&&<> <b><Plain s={s.what}/></b></>}</span>
          </li>})}</ol>:<p className="rail-clear">Nothing here yet.</p>}
          {owner&&<Link className="textlink" href="/admin/activity">See all activity<ArrowRight size={16}/></Link>}
        </section>
      </aside>
    </div>

    <section className="dash-nav" aria-labelledby="dash-nav-h">
      <h2 id="dash-nav-h" className="rail-h">Go to</h2>
      {groups.map(([g,keys])=>{const ks=keys.filter(k=>k&&canSee(owner,k));return ks.length?<div className="nav-group" key={g}>
        <h3>{g}</h3>
        <ul className="nav-cards">{ks.map(k=>{const I=icons[k],m=meta[k];return <li key={k}><Link className="nav-card plain" href={areaHref(k)}>
          <span className="nav-card-ic" aria-hidden><I/></span>
          <span className="nav-card-body"><b>{sections[k]}</b><small>{blurbs[k]}</small>{m&&<span className={'st '+m[1]}>{m[0]}</span>}</span>
          <ArrowRight className="nav-card-go" aria-hidden/>
        </Link></li>})}</ul>
      </div>:null})}
    </section>
  </div>
}
