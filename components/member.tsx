'use client'
import useSWR,{mutate as refresh} from 'swr'
import {useState,useEffect,type ReactNode} from 'react'
import {useRouter,useSearchParams} from 'next/navigation'
import Link from 'next/link'
import {read} from '@/lib/client'
import {learnPage,libraryPage,accountPage} from '@/app/actions/pages'
import type {AudioItem,Lesson} from '@/lib/types'
import {USE_MOCKS} from '@/lib/config'
import {useCopy} from './copy-context'
import {signOut} from '@/app/actions/auth'
import {getEntitlement,updateProfile,deleteAccount} from '@/app/actions/member'
import {listAudio} from '@/app/actions/audio'
import type {ContinueListening} from '@/lib/types'
import {getLesson} from '@/app/actions/courses'
import {price} from '@/lib/editorial'
import {clock,formatDuration,isComplete} from '@/lib/format'
import {useRole} from './shell'
import {Copy,Plain,Action,Intro,Section} from './editorial'
import {SignedOut,Failure,Dialog,Missing,SkeletonPage,SkeletonCard} from './states'
import {TierCard,Transcript,HeroPlayer,LessonDot,lessonTrack,audioTrack,Rail,ArtCard,NextLine,NextLessonCard} from './catalog'
import {Check,Play} from 'lucide-react'
import {tierSlot,type SlotKey} from '@/lib/home-media'
import {SlotImage,useImages} from './slot-image'
import {usePlayer} from './player'
import {useMedia,useThemePreference,useTextSize,useKnownRole,TEXT_SIZES,type Theme,type TextSize} from './hooks'
import {Avatar,PhotoPicker} from './profile'
import {updateAvatar} from '@/app/actions/onboarding'
import {uploadAvatar} from '@/lib/avatar-upload'

/** First name, unless the name is still a `[PLACEHOLDER]`. */
const firstName=(name?:string)=>!name?'there':name.startsWith('[')?name:name.split(' ')[0]
/** Preferred name from onboarding, else first name. */
const greet=(s?:{name:string;onboarding?:{preferredName?:string}}|null)=>s?.onboarding?.preferredName||firstName(s?.name)

/** Greeting by time of day (client clock). */
const partOfDay=()=>{const h=new Date().getHours();return h<12?'morning':h<18?'afternoon':'evening'}

/** Large "Continue your practice" card (D19). Resume plays from the saved spot and opens the full player. */
/** `lesson` / `audio`: what the library page already loaded (Gate 1 B1), so the card needs no read of its own. */
function ContinueCard({resume,theme,lesson,audio}:{resume:ContinueListening;theme:string;lesson?:Lesson|null;audio?:AudioItem[]}){
  return resume.kind==='lesson'?<LessonContinue resume={resume} theme={theme} lesson={lesson}/>:<AudioContinue resume={resume} audio={audio}/>
}
function ContinueShell({theme,art,title,group,left,pct,onResume,ready,href,link}:{theme:string;art:SlotKey;title:string;group:string;left:number;pct:number;onResume:()=>void;ready:boolean;href:string;link:string}){
  return <section className="continue-card" data-tier={theme} aria-labelledby="continue-h">
    <div className="continue-art"><SlotImage slot={art} alt="" fill sizes="(max-width:767px) 100vw, 55vw"/><span className="continue-orb" aria-hidden><i/></span></div>
    <div className="continue-text">
      <small className="eyebrow">Continue your practice</small>
      <h2 id="continue-h"><Plain s={title}/></h2>
      <p className="continue-meta"><Plain s={group}/></p>
      <span className="tier-bar" role="progressbar" aria-label="Progress" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}><i style={{width:pct+'%'}}/></span>
      <p className="continue-meta">{clock(left)} left</p>
      <div className="actions">
        <button className="pill" disabled={!ready} onClick={onResume}><Play size={16}/>Resume</button>
        <Link className="hero-link" href={href}>{link}</Link>
      </div>
    </div>
  </section>
}
function LessonContinue({resume,theme,lesson}:{resume:Extract<ContinueListening,{kind:'lesson'}>;theme:string;lesson?:Lesson|null}){
  const p=usePlayer(),images=useImages(),{data:fetched}=useSWR(lesson?null:['continue-lesson',resume.tierKey,resume.lessonSlug],()=>read(getLesson(resume.tierKey,resume.lessonSlug)))
  const l=lesson??fetched
  const left=Math.max(0,resume.durationSeconds-resume.positionSeconds),pct=resume.durationSeconds?Math.min(100,resume.positionSeconds/resume.durationSeconds*100):0
  return <ContinueShell theme={theme} art={tierSlot(resume.tierKey)} title={resume.lessonTitle} group={resume.tierName} left={left} pct={pct} ready={!!l}
    onResume={()=>{if(!l)return;p.play(lessonTrack(l,{name:resume.tierName,key:resume.tierKey},images),resume.positionSeconds);p.expand()}}
    href={`/courses/${resume.tierKey}/learn/${resume.lessonSlug}`} link="Open the lesson"/>
}
function AudioContinue({resume,audio}:{resume:Extract<ContinueListening,{kind:'audio'}>;audio?:AudioItem[]}){
  const p=usePlayer(),images=useImages(),{data:fetched}=useSWR(audio?null:['continue-audio',resume.categorySlug],()=>read(listAudio({categorySlug:resume.categorySlug})))
  const data=audio??fetched
  const a=data?.find(x=>x.slug===resume.audioSlug),cat={title:resume.categoryTitle,slug:resume.categorySlug}
  const left=Math.max(0,resume.durationSeconds-resume.positionSeconds),pct=resume.durationSeconds?Math.min(100,resume.positionSeconds/resume.durationSeconds*100):0
  return <ContinueShell theme="brown" art="listen.continue" title={resume.audioTitle} group={resume.categoryTitle} left={left} pct={pct} ready={!!a}
    onResume={()=>{if(!a)return;p.play(audioTrack(a,cat,images),resume.positionSeconds);p.expand()}}
    href={`/listen/${resume.categorySlug}/${resume.audioSlug}`} link="Open the audio"/>
}

export function Library(){
  // Gate 1 B1 — one action for the page (outlines and the continued lesson included), once the identity is known.
  const role=useKnownRole(),{data,error,mutate}=useSWR(role===null||role==='visitor'?null:['library-page',role],()=>read(libraryPage()))
  if(role==='visitor')return <SignedOut/>
  if(error)return <Failure retry={mutate}/>
  if(!data)return <SkeletonPage cards={3}/>
  const {session:s,library:owned,tiers,resume,audio,outlines,resumeLesson}=data
  const others=tiers.filter(t=>!owned.some(o=>o.id===t.id))
  const completed=owned.reduce((n,t)=>n+t.completedCount,0),toGo=owned.reduce((n,t)=>n+Math.max(0,t.publishedCount-t.completedCount),0)
  const resumeTheme=resume?.kind==='lesson'?(owned.find(t=>t.key===resume.tierKey)?.theme||'brown'):'brown'
  return <>
    <section className="photo-hero dash-hero">
      <div className="photo-hero-bg"><SlotImage slot="library.hero" fill priority sizes="100vw"/></div>
      <div className="wrap photo-hero-in dash-hero-in">
        <Avatar src={s?.avatarUrl} name={s?.name} size={88} label={s?.avatarUrl?'Your profile photo':undefined}/>
        <div><small className="eyebrow">My library</small><h1><Plain s={`Good ${partOfDay()}, ${greet(s)}.`}/></h1>
          <p>{owned.length?'Welcome back. Your next lesson is waiting whenever you are.':'Welcome. This is your quiet corner, and it fills up as you listen.'}</p>
          {!s?.avatarUrl&&<Link className="hero-link" href="/account#profile">Add a profile photo</Link>}</div>
      </div>
    </section>
    {owned.length?<>
      {resume&&<div className="wrap dash-block"><ContinueCard resume={resume} theme={resumeTheme||'brown'} lesson={resumeLesson} audio={audio}/></div>}
      <div className="wrap dash-block"><div className="dash-stats">
        <div><small>Lessons completed</small><b>{completed}</b><small>across your tiers</small></div>
        <div><small>Lessons to go</small><b>{toGo}</b><small>at your own pace</small></div>
        <div><small>Your tiers</small><b>{owned.length}</b><small>yours for life</small></div>
      </div></div>
      <div className="surface"><section className="wrap section">
        <div className="dash-head"><h2>My tiers</h2><Link className="textlink" href="/courses">View all courses</Link></div>
        <div className="grid3 door-grid">{owned.map(t=><TierCard key={t.key} tier={t} owned extra={<NextLine tierKey={t.key} outline={outlines[t.key]}/>}/>)}{others.map(t=><TierCard key={t.id} tier={t}/>)}</div>
      </section></div>
      <Rail title="Next up" href="/listen">
        {owned.map(t=><NextLessonCard key={t.key} tier={t} outline={outlines[t.key]}/>)}
        {audio.slice(0,4).map(a=><ArtCard key={a.id} a={a}/>)}
      </Rail>
      <div className="dash-gap"/>
    </>:<>
      <div className="wrap dash-block">
        <div className="welcome-card"><div className="welcome-img"><SlotImage slot="library.welcome" fill sizes="(max-width:767px) 100vw, 50vw"/></div>
          <div className="welcome-text"><small className="eyebrow">Your library is empty, for now</small><h2>Begin with a few minutes of quiet.</h2><p>Start with the free audio, or choose a course tier when you&apos;re ready.</p>
            <div className="actions"><Action href="/listen">Start listening — free</Action><Action quiet href="/courses">View the tiers</Action></div></div></div>
        <ol className="welcome-steps">{[['Listen free','Press play on any free session. No cost.'],['Choose a tier','Pay once, keep it for life.'],['Come back anytime','Your place is saved here, on any device.']].map(([h,b],i)=><li key={h}><small className="eyebrow">0{i+1}</small><h3>{h}</h3><p>{b}</p></li>)}</ol>
      </div>
      {/* Gate 1 S3 — no published tier: no section (the welcome card above already links to the courses page). */}
      {tiers.length>0&&<div className="surface"><Section title="Explore the tiers"><div className="grid3 door-grid">{tiers.map(t=><TierCard key={t.id} tier={t}/>)}</div></Section></div>}
    </>}
  </>
}

function Sheet({title,children}:{title:string;children:ReactNode}){
  const desktop=useMedia('(min-width: 768px)',true),[sheetOpen,setSheetOpen]=useState(false)
  return <details className="panel sheet" open={desktop||sheetOpen} onToggle={e=>{if(!desktop)setSheetOpen(e.currentTarget.open)}}><summary onClick={e=>{if(desktop)e.preventDefault()}}><h3>{title}</h3></summary><div className="sheet-body">{children}</div></details>
}

export function Learn({id,slug}:{id:string;slug:string}){
  const known=useKnownRole(),p=usePlayer(),images=useImages(),[dismiss,setDismiss]=useState(false)
  // Gate 1 B1 — one action for the whole page (progress included), once the identity is known.
  const {data,error,mutate}=useSWR(known===null?null:['learn-page',id,slug,known],()=>read(learnPage(id,slug)))
  const l=data?.lesson??undefined,lessons=data?.lessons||[],owned=!!data?.owned,all=data?.progress
  const cur=l?all?.[lessons.findIndex(x=>x.id===l.id)]:undefined
  if(error)return <Failure retry={mutate}/>
  if(!data)return <SkeletonPage player/>
  const {tier:t,modules:mods}=data
  if(!t||!l)return <Missing/>
  if(!owned&&!l.isPreview)return <><Intro title={`This lesson is for ${t.label} members.`} body={`Purchase ${t.label} once and keep every lesson for life.`}/><Section><Action href={'/courses/'+id}><Copy s={`Purchase ${t.label} — ${price(t.pricePence)}`}/></Action></Section></>
  const track=lessonTrack(l,t,images),art=tierSlot(t.key)
  const active=p.track?.id===l.id,pos=cur?.positionSeconds||0
  const done=!!cur?.completedAt||active&&isComplete(p.pos,p.duration)
  const n=lessons.findIndex(x=>x.id===l.id),next=lessons.slice(n+1).find(x=>x.status==='published')
  const published=lessons.filter(x=>x.status==='published')
  // Current lesson counts as complete as soon as it finishes, before the saved progress refreshes.
  const isDone=(x:{id:string})=>x.id===l.id?done:!!all?.[lessons.findIndex(y=>y.id===x.id)]?.completedAt
  const doneCount=published.filter(isDone).length
  return <>
    <div className="learn-head" data-tier={t.theme}><div className="wrap">
      <nav className="crumb" aria-label="Breadcrumb"><Link href={'/courses/'+id}><Plain s={t.name}/></Link> › <Plain s={l.moduleTitle||'[Module title]'}/></nav>
      <h1><Plain s={l.title}/></h1>
      <p className="learn-meta"><span>Lesson {n+1} of {lessons.length}</span><span>{formatDuration(l.durationSeconds)}</span></p>
      {owned&&<div className="learn-bar"><span>Tier progress</span><span className="tier-bar" role="progressbar" aria-label="Tier progress" aria-valuenow={doneCount} aria-valuemin={0} aria-valuemax={published.length}><i style={{width:`${published.length?doneCount/published.length*100:0}%`}}/></span><span>{doneCount} / {published.length}</span></div>}
    </div></div>
    <div className="wrap section learn-grid"><div>
      {l.status!=='published'?<h3>Coming soon</h3>:<>
        <div className="stage">
          <div className="stage-bg"><SlotImage slot={art} fill priority sizes="(max-width:1023px) 100vw, 66vw"/></div>
          {pos>10&&!dismiss&&!done&&!active&&<div className="stage-resume"><span>Pick up where you left off at {clock(pos)}?</span><div className="actions">{['Resume','Start from the beginning'].map((v,i)=><button key={v} className={i?'hero-link':'pill'} onClick={()=>{setDismiss(true);p.play(track,i?0:pos)}}>{v}</button>)}</div></div>}
          <HeroPlayer t={track}/>
        </div>
        {done&&<div className="lesson-done" role="status">
          <span className="lesson-done-check" aria-hidden><Check size={28}/></span>
          <div><h2>Lesson complete.</h2><p>Take a breath before the next one.</p></div>
          {next&&<div className="up-next"><span className="up-next-art"><SlotImage slot={art} alt="" fill sizes="88px"/></span><div><small>Next · {formatDuration(next.durationSeconds)}</small><Link href={`/courses/${id}/learn/${next.slug}`}><b><Plain s={next.title}/></b></Link></div><Link className="pill" href={`/courses/${id}/learn/${next.slug}`}>Next lesson</Link></div>}
        </div>}
        <Transcript lesson md={l.transcriptMd}/>
      </>}
    </div>
    <Sheet title="In this tier">
      {owned&&<p className="fine sheet-count">{doneCount} of {published.length} complete</p>}
      {(mods.length?mods:[{id:'',title:''}]).map((m,i)=>{const ls=m.id?lessons.filter(x=>x.moduleId===m.id):lessons;return ls.length?<div key={m.id||i}>
        {m.title&&<small className="eyebrow sheet-mod"><Plain s={m.title}/></small>}
        {ls.map(x=><Link key={x.id} className="lesson-row lrow" aria-current={x.id===l.id?'page':undefined} href={`/courses/${id}/learn/${x.slug}`}>
          <LessonDot p={x.id===l.id?{positionSeconds:pos,completedAt:done?'done':null}:all?.[lessons.findIndex(y=>y.id===x.id)]} current={x.id===l.id}/>
          <Plain s={x.title}/><small>{formatDuration(x.durationSeconds)}</small></Link>)}
      </div>:null})}
    </Sheet>
    </div></>
}

const ACCOUNT_NAV=[['profile','Profile'],['purchases','Purchases'],['preferences','Preferences'],['sign-out','Sign out'],['delete','Delete account']] as const
const TEXT_LABELS:Record<TextSize,string>={standard:'Standard',large:'Large',xlarge:'Larger'}

export function Account(){
  const role=useRole(),router=useRouter(),[msg,setMsg]=useState(''),[modal,setModal]=useState(false),[confirm,setConfirm]=useState(''),[photoBusy,setPhotoBusy]=useState(false)
  const {theme,choose:chooseTheme}=useThemePreference(),{size,choose:chooseSize}=useTextSize()
  // Gate 1 B1 — one action for the page, once the identity is known.
  const known=useKnownRole(),{data,error,mutate}=useSWR(known===null||known==='visitor'?null:['account-page',known],()=>read(accountPage()))
  if(known==='visitor')return <SignedOut/>
  if(error)return <Failure retry={mutate}/>
  if(!data)return <SkeletonPage/>
  const {session:s,purchases:bills,tiers}=data
  if(!s)return <SignedOut/>
  const leave=()=>{window.dispatchEvent(new Event('rts-role'));void refresh(()=>true);router.push('/')}
  // Mocks off a new photo goes to R2 through the image upload path (D43); removing one clears the profile's address.
  const savePhoto=async(v:string|null)=>{setPhotoBusy(true);const r=v&&!USE_MOCKS?await uploadAvatar(v):await updateAvatar(v);setPhotoBusy(false);setMsg(r.ok?(v?'Photo saved.':'Photo removed.'):r.error);if(r.ok)void mutate()}
  // Purchase lines are "[Tier name] · £[amount] · [date]"; match the tier for its photo.
  const tierFor=(line:string)=>tiers.find(t=>line.startsWith(t.name)||line.includes(t.label))
  return <>
    <section className="intro"><div className="wrap"><small className="eyebrow">Account</small><h1>Your account</h1></div></section>
    <div className="wrap section account-layout">
      <nav className="account-nav" aria-label="Account sections">{ACCOUNT_NAV.map(([id,label])=><a key={id} href={'#'+id} className={id==='delete'?'danger-link':undefined}>{label}</a>)}</nav>
      <div>
        <section className="account-panel" id="profile" aria-labelledby="profile-h"><h2 id="profile-h">Profile</h2><p className="fine">How you appear around the site.</p>
          <div id="photo"><PhotoPicker value={s.avatarUrl} name={s.name} busy={photoBusy} onChange={savePhoto}/></div>
          <form key={role} className="form-stack account-form" onSubmit={async e=>{e.preventDefault();const r=await updateProfile(String(new FormData(e.currentTarget).get('name')));setMsg(r.ok?'Saved.':r.error);if(r.ok)void refresh(()=>true)}}>
            <label>Name<input name="name" defaultValue={s.name} required/></label>
            <label>Email<input readOnly value={s.email}/><small className="fine">Your sign-in email can&apos;t be changed here.</small></label>
            <button className="pill">Save changes</button><span role="status">{msg}</span>
          </form></section>
        <section className="account-panel" id="purchases" aria-labelledby="purchases-h"><h2 id="purchases-h">Purchases</h2><p className="fine">Each tier is a one-time purchase with lifetime access.</p>
          {bills.length?<ul className="purchases">{bills.map(x=>{const t=tierFor(x);return <li key={x}>
            <span className="purchase-art">{t&&<SlotImage slot={tierSlot(t.key)} alt="" fill sizes="64px"/>}</span><Plain s={x}/></li>})}</ul>:<p>No purchases yet.</p>}</section>
        <section className="account-panel" id="preferences" aria-labelledby="preferences-h"><h2 id="preferences-h">Preferences</h2><p className="fine">Saved on this device.</p>
          <div className="pref-row"><div><b>Theme</b><small>Light, dark or match your device.</small></div>
            <div className="seg" role="group" aria-label="Theme">{(['Light','Dark','System'] as Theme[]).map(v=><button key={v} aria-pressed={theme===v} onClick={()=>chooseTheme(v)}>{v}</button>)}</div></div>
          <div className="pref-row"><div><b>Text size</b><small>Makes reading pages and transcripts larger.</small></div>
            <div className="seg" role="group" aria-label="Text size">{TEXT_SIZES.map(v=><button key={v} aria-pressed={(size||'standard')===v} onClick={()=>chooseSize(v)}>{TEXT_LABELS[v]}</button>)}</div></div>
        </section>
        <section className="account-panel" id="sign-out" aria-labelledby="sign-out-h"><h2 id="sign-out-h">Sign out</h2><p className="fine">You can sign back in any time with your email.</p>
          <button className="outline" onClick={async()=>{await signOut();leave()}}>Sign out</button></section>
        <section className="account-panel danger-zone" id="delete" aria-labelledby="delete-h"><h2 id="delete-h">Delete my account</h2><p>This permanently removes your account, your progress and your access to any tiers you&apos;ve purchased. Purchase records required by law are kept in anonymised form.</p>
          <button className="outline danger" onClick={()=>setModal(true)}>Delete my account</button></section>
      </div>
    </div>
    {modal&&<Dialog title="Delete my account" close={()=>setModal(false)}><label>Type DELETE to confirm<input value={confirm} onChange={e=>setConfirm(e.target.value)}/></label><button className="pill" disabled={confirm!=='DELETE'} onClick={async()=>{const r=await deleteAccount();if(r.ok)leave();else setMsg(r.error)}}>Delete permanently</button></Dialog>}
  </>
}

export function Checkout(){
  const role=useRole(),q=useSearchParams(),id=q.get('tier')||'tier-1',[late,setLate]=useState(false),t=useCopy()
  // Gate 1 B2 — only a return from a checkout has anything to confirm: a Stripe `session_id`, or the mock flow's `mock`
  // marker in a mock build (review builds are mock builds). Anything else gets a neutral page: no polling, and never "your payment went through".
  // TODO(5.11): verify the Stripe session on the server (paid, for this member and this tier) before showing success.
  const pending=q.has('session_id')||USE_MOCKS&&q.has('mock')
  // Polls getEntitlement every 2 s (structure M04); success is derived, "slow" after 30 s.
  const {data:ent}=useSWR(pending&&role!=='visitor'?['entitlement',role,id]:null,()=>read(getEntitlement(id)),{refreshInterval:d=>d?0:2000})
  const success=!!ent&&q.get('mock')!=='slow',state=success?'success':late?'slow':'waiting'
  useEffect(()=>{if(!pending||role==='visitor')return;const t=setTimeout(()=>setLate(true),30000);return()=>clearTimeout(t)},[pending,role])
  if(role==='visitor')return <SignedOut/>
  if(!pending)return <div className="section narrow" role="status">
    <h1>{t('courses.checkout.none.heading')}</h1><p>{t('courses.checkout.none.body')}</p>
    <div className="actions"><Action href="/account/library">Go to my library</Action><Action quiet href="/courses">View the tiers</Action></div>
  </div>
  const label=`Tier ${id.slice(-1)}`
  // F-018 — the slow state has body + button only (content.md M04); no invented heading.
  return <div className="section narrow" role="status" aria-live="polite">
    {state==='waiting'&&<><h1>Confirming your payment…</h1><p>This usually takes a few seconds. Please don&apos;t close this page.</p><SkeletonCard count={1}/></>}
    {state==='success'&&<><h1>Welcome, member.</h1><p>{label} is now in your library for life.</p></>}
    {state==='slow'&&<p>Your payment went through, but your access is taking longer than usual. It will appear in your library shortly — we&apos;ve also emailed your receipt.</p>}
    {state!=='waiting'&&<div className="actions">{state==='success'&&<Action href={'/courses/'+id}>Start {label}</Action>}<Action quiet href="/account/library">Go to my library</Action></div>}
  </div>
}
