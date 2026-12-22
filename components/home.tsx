import {Fragment} from 'react'
import {HeroFilm} from './hero-film'
import {Action,Copy} from './editorial'
import {ScrollStory,Words,AudioRail,TierChips} from './story'
import {textOf,type CopyMap} from '@/lib/copy'
import type {SlotKey} from '@/lib/home-media'
import {SlotImage} from './slot-image'

const chapters=[{id:'top',label:'Film'},{id:'welcome',label:'Welcome'},{id:'listen-now',label:'Free audio'},{id:'philosophy',label:'The philosophy'},{id:'courses',label:'Courses'},{id:'coaching',label:'1:1 coaching'},{id:'return',label:'Unplug. Remember. Return.'}]

/** Full-screen photo chapter. Pinned while the next one slides over it. */
function Chapter({id,img,n,children}:{id:string;img:SlotKey;n:number;children:React.ReactNode}){
  return <section className="chap reveal" id={id} data-dark aria-labelledby={id+'-h'}>
    <div className="chap-bg"><SlotImage slot={img} fill sizes="100vw"/></div>
    <div className="chap-text"><span className="chap-count" aria-hidden>0{n} / 03</span>{children}</div>
  </section>
}

/** `copy`: the home page's copy (getPageCopy('home')). Missing keys show their code default. */
export function Home({copy:m={}}:{copy?:CopyMap}){
  const t=textOf(m),welcome=t('home.welcome')
  // Teaser body slot (PLAN.md Sprint 1.1 task 4): renders nothing until her text fills the key.
  const teaser=t('home.philosophy.teaser')
  return <ScrollStory chapters={chapters}>
    <div id="top" data-dark><HeroFilm/></div>

    <section id="welcome" className="story-welcome">
      {welcome.split(/\n{2,}/).map((s,i)=><Words key={i} s={s}/>)}
      <div className="actions"><Action href="/listen">{t('home.welcome.primary')}</Action><Action quiet href="/philosophy">{t('home.welcome.secondary')}</Action></div>
    </section>

    <section id="listen-now" className="story-listen" aria-labelledby="listen-now-h">
      <div className="wrap story-listen-top"><div><small className="eyebrow">{t('home.listen.eyebrow')}</small><h2 id="listen-now-h">{t('home.listen.heading')}</h2><p className="lead">{t('home.listen.body')}</p></div></div>
      <AudioRail/>
      <div className="wrap"><Action quiet href="/listen">{t('home.listen.all')}</Action></div>
    </section>

    <div className="chapters">
      <Chapter id="philosophy" img="home.chapter.philosophy" n={1}>
        <small className="eyebrow">{t('home.philosophy.eyebrow')}</small><h2 id="philosophy-h">{t('home.philosophy.heading')}</h2>
        {teaser&&<p><Copy s={teaser}/></p>}
        <blockquote>{t('home.philosophy.quote')}</blockquote>
        <Action href="/philosophy">{t('home.philosophy.cta')}</Action>
      </Chapter>
      <Chapter id="courses" img="home.chapter.courses" n={2}>
        <small className="eyebrow">{t('home.courses.eyebrow')}</small><h2 id="courses-h">{t('home.courses.heading')}</h2>
        <p><Copy s={t('home.courses.body')}/></p><TierChips/>
        <Action href="/courses">{t('home.courses.cta')}</Action>
        <p className="chap-fine">{t('home.courses.note')}</p>
      </Chapter>
      <Chapter id="coaching" img="home.chapter.coaching" n={3}>
        {/* C3 — her exact wording (verbatim keys), rendered as plain text. */}
        <small className="eyebrow">{t('home.coaching.eyebrow')}</small><h2 id="coaching-h">{t('coaching.card.heading')}</h2>
        <p>{t('coaching.card.body')}</p>
        <Action href="/coaching">{t('home.coaching.cta')}</Action>
      </Chapter>
    </div>

    <section id="return" className="story-close reveal">
      <h2>{t('home.closing.heading').split(/\s+/).filter(Boolean).map((w,i)=><Fragment key={w}>{i>0&&' '}<span>{w}</span></Fragment>)}</h2>
      <p className="lead">{t('home.closing')}</p>
      <Action href="/listen">{t('home.closing.cta')}</Action>
    </section>
  </ScrollStory>
}
