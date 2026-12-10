'use client'
import {useCopy} from '@/components/copy-context'
import useSWR from 'swr'
import Image from 'next/image'
import Link from 'next/link'
import {useRouter,useSearchParams} from 'next/navigation'
import {useState,useRef,useEffect,type ReactNode,type CSSProperties} from 'react'
import {Headphones,Play,Pause,LockKeyhole,Check,ArrowRight,ArrowLeft,RotateCcw,RotateCw,Infinity as InfinityIcon,FileText,History} from 'lucide-react'
import {listAudio,listCategories,getPlaybackUrl} from '@/app/actions/audio'
import {listLessons} from '@/app/actions/courses'
import {getContinueListening,listProgress} from '@/app/actions/member'
import {startCheckout} from '@/app/actions/checkout'
import {read} from '@/lib/client'
import {tierPage,tierGrid} from '@/app/actions/pages'
import type {TierGridData} from '@/lib/services/pages'
import type {LessonProgress,Lesson} from '@/lib/types'
import {useKnownRole} from './hooks'
import type {AudioItem,AudioCategory,TierSummary,OwnedTier,TierKey} from '@/lib/types'
import {coverFor,focalStyle,tierSlot,type GetImage} from '@/lib/home-media'
import {SlotImage,useImages} from './slot-image'
import {price} from '@/lib/editorial'
import {purchaseIntent} from '@/lib/intent'
import {formatDuration,formatHours,clock} from '@/lib/format'
import {Intro,Section,Copy,Plain,Action,Refund,Wellbeing,Article} from './editorial'
import {usePlayer,keys,blockSpace,type Track} from './player'
import {useRole} from './shell'
import {Failure,Missing,SkeletonCard,SkeletonPage} from './states'

export const source=(id:string,kind:'audio'|'lesson')=>()=>getPlaybackUrl({id,kind})
const plural=(n:number,word:string)=>`${n} ${word}${n===1?'':'s'}`
const DOWNLOAD_NOTE="Audio streams here and can't be downloaded."
/** D4 — visible marker so a review-only sample price is never mistaken for launch pricing. */
export const ReviewPrice=({show}:{show:boolean})=>show?<span className="badge">Review price</span>:null

export function Transcript({md,lesson=false}:{md?:string;lesson?:boolean}){const [show,S]=useState(false);return <div className="transcript"><h3>Transcript</h3><button className="textlink" aria-expanded={show} onClick={()=>S(!show)}>{show?'Hide':'Show'} transcript</button>{show&&<Article value={md||`The transcript for this ${lesson?'lesson':'audio'} is coming soon.`}/>}</div>}

type Cat={title:string;slug:string}
const audioHref=(a:AudioItem,cat?:Cat)=>cat?`/listen/${cat.slug}/${a.slug}`:'/listen'
/** Player track for a free audio item, with artwork and a link back to its page for the now-playing view. */
export const audioTrack=(a:AudioItem,cat:Cat|undefined,images:GetImage):Track=>{const c=coverFor(a,images);return {id:a.id,title:a.title,group:cat?.title||'Free audio',kind:'audio',duration:a.durationSeconds,getSourceUrl:source(a.id,'audio'),cover:c.src,focal:c.focal,href:audioHref(a,cat)}}

/** Artwork card (UI revamp): cover image with a play button, duration and title. Short audio (≤ 5 min) gets a square card. */
export function ArtCard({a,cat,wide=false}:{a:AudioItem;cat?:Cat;wide?:boolean}){
  const p=usePlayer(),images=useImages(),img=coverFor(a,images),on=p.track?.id===a.id&&p.playing,short=a.durationSeconds<=300
  return <article className={'rail-card'+(wide?' wide':short?' square':'')}>
    <div className="art">
      <Image src={img.src} alt={img.alt} style={focalStyle(img.focal)} fill sizes={wide?'(max-width:767px) 85vw, 40vw':'(max-width:767px) 65vw, 24vw'}/>
      <span className="dur">{formatDuration(a.durationSeconds)}</span>
      <button className="play" aria-label={`${on?'Pause':'Play'} ${a.title}`} onClick={()=>p.play(audioTrack(a,cat,images))}>{on?<Pause size={18}/>:<Play size={18}/>}</button>
    </div>
    <small>{cat?<Plain s={cat.title}/>:'Free audio'}</small>
    <Link href={audioHref(a,cat)}><b><Plain s={a.title}/></b></Link>
  </article>
}

/** Sideways row with a heading, an optional "See all" link and ← → buttons on laptops. */
export function Rail({title,href,children}:{title:ReactNode;href?:string;children:ReactNode}){
  const ref=useRef<HTMLDivElement>(null),go=(d:number)=>ref.current?.scrollBy({left:d*ref.current.clientWidth*.7,behavior:'smooth'})
  return <section className="lib-row">
    <div className="wrap lib-row-head"><h2>{title}</h2>{href&&<Link className="textlink" href={href}>See all</Link>}
      <span className="lib-arrows"><button className="round-btn" aria-label="Scroll left" onClick={()=>go(-1)}><ArrowLeft size={18}/></button><button className="round-btn" aria-label="Scroll right" onClick={()=>go(1)}><ArrowRight size={18}/></button></span></div>
    <div className="rail" ref={ref}>{children}</div>
  </section>
}

/** Course link with a photo, used at the foot of the listening pages. */
function PhotoUpsell(){return <section className="wrap section"><div className="photo-upsell">
  <div className="photo-upsell-img"><SlotImage slot="listen.upsell" fill sizes="(max-width:767px) 100vw, 50vw"/></div>
  <div className="photo-upsell-text"><small className="eyebrow">Courses</small><h2>Ready to go deeper?</h2><p>The course tiers take you further, lesson by lesson.</p><Action href="/courses">View the tiers</Action></div>
</div></section>}

/** Signed-in members with something in progress see it first: a course lesson, else free audio. */
function ContinueRow(){
  const role=useRole(),{data}=useSWR(role==='visitor'?null:['continue',role],()=>read(getContinueListening()))
  if(!data)return null
  const left=Math.max(0,data.durationSeconds-data.positionSeconds),pct=data.durationSeconds?Math.round(data.positionSeconds/data.durationSeconds*100):0
  const href=data.kind==='lesson'?`/courses/${data.tierKey}/learn/${data.lessonSlug}`:`/listen/${data.categorySlug}/${data.audioSlug}`
  const title=data.kind==='lesson'?data.lessonTitle:data.audioTitle,group=data.kind==='lesson'?data.tierName:data.categoryTitle
  return <Rail title="Continue listening"><article className="rail-card wide">
    <Link href={href} className="art" aria-label={`Resume ${title}`}>
      <SlotImage slot="listen.continue" fill sizes="(max-width:767px) 85vw, 40vw"/><span className="dur">{formatDuration(left)} left</span><span className="play" aria-hidden><Play size={18}/></span><span className="done" aria-hidden><i style={{width:pct+'%'}}/></span>
    </Link>
    <small><Plain s={group}/></small><b><Plain s={title}/></b>
  </article></Rail>
}

/** Glass player bar on the audio page hero. */
export function HeroPlayer({t}:{t:Track}){
  const p=usePlayer(),on=p.track?.id===t.id,total=on?p.duration:t.duration,at=on?p.pos:0
  return <div className="hero-player" onKeyDown={e=>{if(on)keys(e,p)}} onKeyUp={e=>{if(on)blockSpace(e)}} onContextMenu={e=>e.preventDefault()}>
    <button className="hero-play" aria-label={`${on&&p.playing?'Pause':'Play'} ${t.title}`} onClick={()=>p.play(t)}>{on&&p.playing?<Pause/>:<Play/>}</button>
    <div className="hero-scrub">
      <input aria-label="Progress" type="range" min={0} max={Math.max(1,Math.round(total))} step={1} value={Math.floor(at)} onChange={e=>on?p.seek(+e.target.value):p.play(t,+e.target.value)} style={{'--fill':`${total?Math.min(100,at/total*100):0}%`} as CSSProperties}/>
      <div className="hero-time"><span>{clock(at)}</span><span>{clock(total)}</span></div>
    </div>
    <div className="hero-extra">
      <button className="icon" disabled={!on} aria-label="Back 15 seconds" onClick={()=>p.skip(-15)}><RotateCcw/></button>
      <button className="icon" disabled={!on} aria-label="Forward 15 seconds" onClick={()=>p.skip(15)}><RotateCw/></button>
      <label><span className="sr-only">Playback speed</span><select value={p.speed} onChange={e=>p.rate(+e.target.value)}>{[0.75,1,1.25,1.5,2].map(n=><option key={n} value={n}>{n}×</option>)}</select></label>
    </div>
  </div>
}

function AudioPage({a,cat,next}:{a:AudioItem;cat:AudioCategory;next?:AudioItem}){
  const p=usePlayer(),images=useImages(),t=audioTrack(a,cat,images),img=coverFor(a,images),nextImg=next&&coverFor(next,images)
  return <>
    <section className="photo-hero">
      <div className="photo-hero-bg"><Image src={img.src} alt={img.alt} style={focalStyle(img.focal)} fill priority sizes="100vw"/></div>
      <div className="wrap photo-hero-in">
        <nav className="crumb" aria-label="Breadcrumb"><Link href="/listen">Free audio</Link> / <Link href={'/listen/'+cat.slug}><Plain s={cat.title}/></Link></nav>
        <h1><Plain s={a.title}/></h1><p><Plain s={a.description}/></p>
        <HeroPlayer t={t}/>
      </div>
    </section>
    <div className="wrap section audio-body">
      <aside className="audio-facts"><div><b>Length</b>{formatDuration(a.durationSeconds)}</div><div><b>Category</b><Link href={'/listen/'+cat.slug}><Plain s={cat.title}/></Link></div><p className="fine">{DOWNLOAD_NOTE}</p></aside>
      <div><Transcript md={a.transcriptMd}/>
        {next&&nextImg&&<div className="up-next">
          <span className="up-next-art"><Image src={nextImg.src} alt="" style={focalStyle(nextImg.focal)} fill sizes="88px"/></span>
          <div><small>Up next · {formatDuration(next.durationSeconds)}</small><Link href={audioHref(next,cat)}><b><Plain s={next.title}/></b></Link></div>
          <button className="outline compact" onClick={()=>p.play(audioTrack(next,cat,images))}>Play next</button>
        </div>}
        <Action quiet href="/listen">All free audio</Action>
      </div>
    </div>
    <PhotoUpsell/>
  </>
}

export function AudioLibrary({parts=[]}:{parts?:string[]}){
  const t=useCopy()
  const q=useSearchParams(),router=useRouter(),filter=parts[0]||q.get('category')||'',p=usePlayer(),images=useImages()
  const {data,error,mutate}=useSWR(['audio',filter],()=>Promise.all([read(listAudio({categorySlug:filter||undefined})),read(listCategories())]))
  if(error)return <Failure retry={mutate}/>
  if(!data)return <SkeletonPage cards={parts[1]?0:6} player={!!parts[1]}/>
  const [items,cats]=data,cat=cats.find(c=>c.slug===filter),catOf=(a:AudioItem)=>cats.find(c=>c.id===a.categoryId)
  if(parts.length&&!cat)return <Missing/>
  if(parts[1]){
    const i=items.findIndex(x=>x.slug===parts[1]),a=items[i]
    if(!a)return <Missing/>
    return <AudioPage a={a} cat={cat!} next={items[i+1]}/>
  }
  const chips=<div className="wrap filters scroller lib-chips">{[{slug:'',title:'All'},...cats].map(c=><button key={c.slug} aria-pressed={filter===c.slug} onClick={()=>router.push(c.slug?`/listen?category=${c.slug}`:'/listen',{scroll:false})}><Plain s={c.title}/></button>)}</div>
  // One category (from a chip or /listen/<category>): its own heading and a wrapping grid of artwork cards.
  if(cat)return <>
    <Intro title={cat.title} body={cat.description}><Action quiet href="/listen">All free audio</Action></Intro>
    {!parts.length&&<div className="lib-chips-pad">{chips}</div>}
    <div className="wrap section">{items.length?<div className="art-grid">{items.map(a=><ArtCard key={a.id} a={a} cat={cat}/>)}</div>:<p className="panel">There&apos;s nothing in this category yet.</p>}<p className="fine">{DOWNLOAD_NOTE}</p></div>
    <PhotoUpsell/></>
  // All: featured hero, then one sideways row per category.
  const f=items[0],fc=f&&catOf(f),fi=f&&coverFor(f,images) // TODO(backend): owner-chosen featured audio; newest for now.
  return <>
    {f?<section className="photo-hero listen-hero">
      <div className="photo-hero-bg"><Image src={fi.src} alt={fi.alt} style={focalStyle(fi.focal)} fill priority sizes="100vw"/></div>
      <div className="wrap photo-hero-in">
        <small className="eyebrow">Featured · free</small><h1><Plain s={f.title}/></h1><p><Plain s={f.description}/></p>
        <div className="actions"><button className="pill" onClick={()=>p.play(audioTrack(f,fc,images))}>{p.track?.id===f.id&&p.playing?<Pause size={16}/>:<Play size={16}/>} {p.track?.id===f.id&&p.playing?'Pause':'Play'} · {formatDuration(f.durationSeconds)}</button>{fc&&<Link className="hero-link" href={audioHref(f,fc)}>Details and transcript</Link>}</div>
      </div>
    </section>:<Intro title="Free audio" body={t('listen.intro')}/>}
    <div className="lib-chips-pad">{chips}</div>
    <ContinueRow/>
    {items.length?cats.map(c=>{const list=items.filter(a=>a.categoryId===c.id);return list.length?<Rail key={c.id} title={<Plain s={c.title}/>} href={'/listen/'+c.slug}>{list.map(a=><ArtCard key={a.id} a={a} cat={c}/>)}</Rail>:null}):<p className="wrap panel">{t('listen.empty')}</p>}
    <p className="wrap fine lib-note">{DOWNLOAD_NOTE}</p>
    <PhotoUpsell/></>
}

/** F-021 — labelled SVG progress ring for owned tiers. */
function Ring({percent}:{percent:number}){const r=20,c=2*Math.PI*r,p=Math.min(100,Math.max(0,percent));return <svg className="ring" width="52" height="52" viewBox="0 0 52 52" role="img" aria-label={`${p}% complete`}><circle cx="26" cy="26" r={r} fill="none" stroke="currentColor" strokeOpacity=".25" strokeWidth="4"/><circle cx="26" cy="26" r={r} fill="none" stroke="var(--tier-accent)" strokeWidth="4" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c*(1-p/100)} transform="rotate(-90 26 26)"/></svg>}

/** Tier card (UI revamp, D18): the tier's photo on top, its colour panel below. */
export function TierCard({tier,owned,extra}:{tier:TierSummary|OwnedTier;owned?:boolean;extra?:ReactNode}){
  const o='percent' in tier&&owned?tier:null
  return <article className="tier-card tier-door" data-tier={tier.theme}>
    <div className="door-img"><SlotImage slot={tierSlot(tier.key)} fill sizes="(max-width:767px) 100vw, 33vw"/></div>
    <div className="door-body">
      <div className="row"><small className="eyebrow">{tier.label}</small><Headphones size={22} strokeWidth={1.3} aria-hidden/></div>
      <h3><Plain s={tier.name}/></h3><p><Plain s={tier.tagline}/></p>{extra}
      <div className="tier-end">
        {o?<div className="row owned"><Ring percent={o.percent}/><div><p>{o.percent}% complete</p><p>{o.completedCount} of {plural(o.publishedCount,'lesson')}</p></div></div>
          :<><p>{plural(tier.lessonCount,'lesson')}{tier.totalSeconds>0&&<> · {formatHours(tier.totalSeconds)} hrs</>}</p><b className="door-price"><Copy s={price(tier.pricePence)}/></b><ReviewPrice show={tier.samplePrice}/></>}
        <Link className="textlink door-link" href={`/courses/${tier.key}`}>{o?'Continue':`Explore ${tier.label}`}<ArrowRight size={16}/></Link>
      </div>
    </div>
  </article>
}

/** The tier list with the caller's library, for the owned flags: one action (Gate 1 B1), fetched once the identity is
 *  known, unless the page already loaded it (`pre`). */
function useTierGrid(pre?:TierGridData){
  const role=useKnownRole(),r=useSWR(pre||role===null?null:['tier-grid',role],()=>read(tierGrid()))
  return pre?{data:pre,error:undefined,mutate:r.mutate}:r
}
export function TierGrid({exclude,ownedOnly=false,data:pre}:{exclude?:string;ownedOnly?:boolean;data?:TierGridData}){
  const t=useCopy(),{data,error,mutate}=useTierGrid(pre)
  if(error)return <Failure retry={mutate}/>
  if(!data)return <SkeletonCard count={exclude?2:3} tier/>
  const {tiers:all,library}=data
  const shown=all.filter(x=>x.key!==exclude&&(!ownedOnly||library.some(l=>l.id===x.id)))
  // Gate 1 S4 — never an empty grid: the courses page says so; "other tiers" renders nothing (OtherTiers hides it).
  if(!shown.length)return exclude?null:<div className="panel" role="status">{t('courses.empty')}</div>
  return <div className={'grid3 door-grid'+(exclude?' two':'')}>{shown.map(x=>{const own=library.find(l=>l.id===x.id);return <TierCard key={x.id} tier={own||x} owned={!!own}/>})}</div>
}
/** "Explore other tiers" on a tier page, hidden when no other tier is published (Gate 1 S4). */
export function OtherTiers({id,data:pre}:{id:string;data?:TierGridData}){
  const {data}=useTierGrid(pre)
  if(data&&!data.tiers.some(t=>t.key!==id))return null
  return <Section title="Explore other tiers"><TierGrid exclude={id} data={data}/></Section>
}

export function Courses(){
  const t=useCopy()
  return <>
  <section className="photo-hero">
    <div className="photo-hero-bg"><SlotImage slot="courses.hero" fill priority sizes="100vw"/></div>
    <div className="wrap photo-hero-in"><small className="eyebrow">Courses</small><h1>{t('courses.hero.heading')}</h1><p><Copy s={t('courses.hero.body')}/></p></div>
  </section>
  <div className="surface"><section className="wrap section how-steps" aria-label="How it works">{([1,2,3] as const).map(n=><div className="step" key={n}><span className="step-n" aria-hidden>{n}</span><h3>{t(`courses.step.${n}.label`)}</h3><p>{t(`courses.step.${n}.body`)}</p></div>)}</section></div>
  <Section><TierGrid/><Refund/></Section>
  <div className="surface"><Section title="FAQ">{([1,2,3,4,5,6] as const).map(n=><details key={n}><summary>{t(`courses.faq.${n}.question`)}</summary><p><Copy s={t(`courses.faq.${n}.answer`)}/></p></details>)}</Section></div>
</>}

type Progress={positionSeconds:number;completedAt?:string|null}|null|undefined
/** Lesson status dot: tick when complete, half circle when started (or current), empty otherwise. */
export function LessonDot({p,current=false}:{p:Progress;current?:boolean}){
  const done=!!p?.completedAt,started=!done&&(p?.positionSeconds||0)>0
  return <span className={'ldot'+(done?' ok':started||current?' half':'')} role="img" aria-label={done?'Completed':started?'In progress':'Not started'}>{done&&<Check size={12}/>}</span>
}
/** Per-lesson progress for a member who owns the tier: one batched read (listProgress), once the identity is known. */
export function useTierProgress(tierId:string,lessonIds:string[],on:boolean){
  const role=useKnownRole()
  return useSWR(on&&role!==null&&lessonIds.length?['tier-progress',role,tierId,lessonIds.join()]:null,()=>read(listProgress(lessonIds))).data
}
export const lessonTrack=(l:{id:string;title:string;slug:string;durationSeconds:number},t:{name:string;key:TierKey},images:GetImage):Track=>{const c=images(tierSlot(t.key));return {id:l.id,title:l.title,group:t.name,kind:'lesson',duration:l.durationSeconds,getSourceUrl:source(l.id,'lesson'),cover:c.src,focal:c.focal,href:`/courses/${t.key}/learn/${l.slug}`}}

export function TierLanding({id}:{id:string}){
  const role=useRole(),known=useKnownRole(),router=useRouter(),q=useSearchParams(),p=usePlayer(),images=useImages(),[msg,setMsg]=useState('')
  const hero=useRef<HTMLElement>(null),[bar,setBar]=useState(false)
  // Gate 1 B1 — one action for the whole page, once the identity is known (no visitor-then-member double fetch).
  const {data,error,mutate}=useSWR(known===null?null:['tier-page',id,known],()=>read(tierPage(id)))
  const owned=!!data?.owned,lessons=data?.lessons||[],prog=data?.progress
  // The buy bar appears once the hero (and its Buy button) has scrolled away.
  useEffect(()=>{const el=hero.current;if(!el||owned)return;const io=new IntersectionObserver(([e])=>setBar(!e.isIntersecting),{threshold:0});io.observe(el);return()=>io.disconnect()},[data,owned])
  if(error)return <Failure retry={mutate}/>
  if(!data)return <SkeletonPage/>
  const {tier:t,modules:mods}=data
  if(!t)return <Missing/>
  const lesson=lessons.find(l=>l.status==='published'),total=lessons.reduce((n,l)=>n+l.durationSeconds,0)
  const preview=lessons.find(l=>l.isPreview&&l.status==='published')
  const at=(l:{id:string})=>prog?.[lessons.findIndex(x=>x.id===l.id)]
  const published=lessons.filter(l=>l.status==='published'),doneCount=published.filter(l=>at(l)?.completedAt).length
  const resume=published.find(l=>!at(l)?.completedAt)||lesson
  async function buy(){
    if(owned){router.push(resume?`/courses/${id}/learn/${resume.slug}`:'/account/library');return}
    if(role==='visitor')router.push(`/sign-in?next=/courses/${id}&intent=${purchaseIntent(id)}`)
    else{const r=await startCheckout(id);if(r.ok)router.push(r.data.url);else setMsg(r.error)}
  }
  const canBuy=!(t.pricePence===null||!lesson),buyLabel=<Copy s={`Purchase ${t.label} — ${price(t.pricePence)}`}/>
  const previewOn=!!preview&&p.track?.id===preview.id&&p.playing
  return <>
    <section className="photo-hero tier-photo" data-tint={t.theme} ref={hero}>
      <div className="photo-hero-bg"><SlotImage slot={tierSlot(t.key)} fill priority sizes="100vw"/></div>
      <div className="wrap photo-hero-in">
        <small className="eyebrow">{t.label}</small><h1><Plain s={t.name}/></h1><p><Plain s={t.tagline}/></p>
        {t.descriptionMd&&<p className="tier-desc"><Plain s={t.descriptionMd}/></p>}
        {owned?<div className="tier-progress"><span>{doneCount} of {plural(published.length,'lesson')}</span><span className="tier-bar" role="progressbar" aria-label="Tier progress" aria-valuenow={doneCount} aria-valuemin={0} aria-valuemax={published.length}><i style={{width:`${published.length?doneCount/published.length*100:0}%`}}/></span><button className="pill" onClick={buy}>Continue<ArrowRight size={16}/></button></div>
          :<div className="tier-buy">
            <span className="tier-price"><Copy s={price(t.pricePence)}/></span><small>One-time payment · Lifetime access <ReviewPrice show={t.samplePrice}/></small>
            <button className="pill" disabled={!canBuy} title={t.pricePence===null?'Price coming soon':!lesson?'Coming soon':undefined} onClick={buy}>{buyLabel}<ArrowRight size={16}/></button>
            {preview&&<button className="hero-link" onClick={()=>p.play(lessonTrack(preview,t,images))}>{previewOn?<Pause size={15}/>:<Play size={15}/>}&nbsp;{previewOn?'Pause the free preview':'Listen to a free preview'}</button>}
          </div>}
        {(msg||q.get('checkout')==='cancelled')&&<p role="status">{msg||"Checkout cancelled. You haven't been charged."}</p>}
      </div>
    </section>
    <div className="tier-stats"><div className="wrap">{[[String(lessons.length),lessons.length===1?'Lesson':'Lessons'],[`${formatHours(total)} hrs`,'Of guided audio'],[String(mods.length),mods.length===1?'Module':'Modules'],['For life','Pay once, keep it']].map(([b,s])=><div key={s}><b>{b}</b><small>{s}</small></div>)}</div></div>
    <section className="wrap section journey">
      <div><small className="eyebrow">What&apos;s inside</small><h2>Your journey through {t.label}</h2><p className="lead">Work through it in order, or dip in wherever you need. Your place is saved on every device.</p></div>
      {mods.length?<ol className="mods">{mods.map((m,i)=>{const ls=lessons.filter(l=>l.moduleId===m.id),modDone=owned&&ls.length>0&&ls.every(l=>at(l)?.completedAt)
        return <li key={m.id} className={'mod'+(modDone?' done':'')}><details open={i===0}><summary><span className="mod-dot" aria-hidden>{modDone?<Check size={14}/>:i+1}</span><span className="mod-head"><span className="mod-title"><Plain s={m.title}/></span><small>{plural(ls.length,'lesson')} · {formatDuration(ls.reduce((n,l)=>n+l.durationSeconds,0))}</small></span></summary>
          {ls.map(l=>{const pv=l.isPreview&&l.status==='published',on=p.track?.id===l.id&&p.playing
            return <div className="lesson-row lrow" key={l.id}>
              {owned&&<LessonDot p={at(l)}/>}
              <Link href={`/courses/${id}/learn/${l.slug}`}><Plain s={l.title}/> <small>· {formatDuration(l.durationSeconds)}</small></Link>
              {!owned&&<small className="badge">{l.isPreview?'Free preview':'Members only'}</small>}
              {!owned&&(pv?<button className="outline compact" aria-label={`${on?'Pause':'Play'} ${l.title}`} onClick={()=>p.play(lessonTrack(l,t,images))}>{on?<Pause size={14}/>:<Play size={14}/>}Preview</button>:!l.isPreview&&<LockKeyhole size={16} role="img" aria-label="Locked lesson"/>)}
            </div>})}</details></li>})}</ol>:<div className="panel">Coming soon</div>}
    </section>
    <div className="surface"><section className="wrap section"><small className="eyebrow">What you get</small>
      <div className="gets">{([[InfinityIcon,'Lifetime access',`Every lesson in ${t.label}, for good.`],[FileText,'Transcripts','Read along, or read later.'],[History,'Progress saved','Pick up where you left off, on any device.']] as const).map(([I,h,b])=><div key={h}><I size={24} strokeWidth={1.4} aria-hidden/><h3>{h}</h3><p>{b}</p></div>)}</div>
      <Refund/><Wellbeing/></section></div>
    <OtherTiers id={id} data={data.others}/>
    {!owned&&<div className={'buy-bar'+(bar?' show':'')} aria-hidden={!bar}><span className="buy-bar-name">{t.label} · <Plain s={t.name}/></span><b><Copy s={price(t.pricePence)}/></b><button className="pill" tabIndex={bar?0:-1} disabled={!canBuy} onClick={buy}>{buyLabel}</button></div>}
  </>
}

/** The member's next unfinished lesson in a tier they own (D19). `done` once every published lesson is complete. */
export type TierOutline={lessons:Lesson[];progress:LessonProgress[]}
export function useNextLesson(tierKey:string,pre?:TierOutline){
  const {data:fetched}=useSWR(pre?null:['lessons',tierKey],()=>read(listLessons(tierKey)))
  const lessons=pre?.lessons??fetched
  const pub=(lessons||[]).filter(l=>l.status==='published')
  const fetchedProg=useTierProgress(tierKey,pub.map(l=>l.id),!pre&&pub.length>0)
  const prog=pre?pre.progress:fetchedProg
  if(!lessons)return null
  if(!pub.length)return {lesson:undefined,number:0,done:false}
  if(!prog)return null
  const i=pub.findIndex((_,k)=>!prog[k]?.completedAt)
  return i<0?{lesson:undefined,number:0,done:true}:{lesson:pub[i],number:lessons.findIndex(l=>l.id===pub[i].id)+1,done:false}
}
/** "Next up" line inside an owned tier card. */
export function NextLine({tierKey,outline}:{tierKey:TierKey;outline?:TierOutline}){
  const n=useNextLesson(tierKey,outline)
  if(!n)return null
  return <p className="next-line">{n.done?'Tier complete. Revisit any lesson.':n.lesson?<>{n.number===1?'Start with':'Next up'}<b><Plain s={n.lesson.title}/></b></>:'Lessons coming soon.'}</p>
}
/** Artwork card for the member's next lesson in a tier (Next up row). */
export function NextLessonCard({tier,outline}:{tier:{key:TierKey;name:string;label:string};outline?:TierOutline}){
  const n=useNextLesson(tier.key,outline),p=usePlayer(),images=useImages()
  if(!n?.lesson)return null
  const l=n.lesson,on=p.track?.id===l.id&&p.playing,href=`/courses/${tier.key}/learn/${l.slug}`
  return <article className="rail-card">
    <div className="art"><SlotImage slot={tierSlot(tier.key)} alt="" fill sizes="(max-width:767px) 65vw, 24vw"/><span className="dur">{formatDuration(l.durationSeconds)}</span>
      <button className="play" aria-label={`${on?'Pause':'Play'} ${l.title}`} onClick={()=>p.play(lessonTrack(l,tier,images))}>{on?<Pause size={18}/>:<Play size={18}/>}</button></div>
    <small>{tier.label} · Lesson {n.number}</small>
    <Link href={href}><b><Plain s={l.title}/></b></Link>
  </article>
}
