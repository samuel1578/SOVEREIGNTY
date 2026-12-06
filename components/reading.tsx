import {Intro,Article,Action,Copy,Plain,Wellbeing} from './editorial'
import {headingId,isLegalSlug} from '@/lib/editorial'
import {textOf,type CopyMap} from '@/lib/copy'
import type {SlotKey} from '@/lib/home-media'
import {SlotImage} from './slot-image'
import {Contents,ReadingProgress} from './contents'
import {REVIEW} from '@/lib/config'

/** Photo hero shared by the reading pages (D21). */
function PhotoHero({eyebrow,title,body,img}:{eyebrow:string;title:string;body?:string;img:SlotKey}){
  return <section className="photo-hero">
    <div className="photo-hero-bg"><SlotImage slot={img} fill priority sizes="100vw"/></div>
    <div className="wrap photo-hero-in"><small className="eyebrow">{eyebrow}</small><h1><Plain s={title}/></h1>{body&&<p><Copy s={body}/></p>}</div>
  </section>
}

/** `copy`: the page's copy and the global copy (getPageCopy). Missing keys show their code default. */
export function Reading({slug,copy:m={}}:{slug:string;copy?:CopyMap}){
  const t=textOf(m)
  const body=slug==='about'?t('about.body'):slug==='philosophy'?t('philosophy.body'):isLegalSlug(slug)?t(`legal.${slug}`):''
  // About (D21): portrait-led split, her story beside it.
  if(slug==='about')return <section className="about-split">
    <div className="about-portrait"><SlotImage slot="page.about" fill priority sizes="(max-width:1023px) 100vw, 46vw"/></div>
    <div className="about-text">
      <small className="eyebrow">{t('about.hero.eyebrow')}</small><h1><Plain s={t('about.hero.heading')}/></h1><p className="lead"><Copy s={t('about.hero.sub')}/></p>
      <Article value={body}/>
      <div className="actions"><Action href="/coaching">{t('about.cta.primary')}</Action><Action quiet href="/listen">{t('about.cta.secondary')}</Action></div>
    </div>
  </section>
  // Philosophy (D21): a calm long-read. Her text stays verbatim; `>` lines in it render as pull-quote bands.
  if(slug==='philosophy'){
    const items=body.split(/\n+/).flatMap(s=>s.startsWith('#### ')?[{id:headingId(s.slice(5)),title:s.slice(5)}]:[])
    const minutes=Math.max(1,Math.round(body.split(/\s+/).length/220))
    return <div className="philosophy">
      <PhotoHero eyebrow={t('philosophy.hero.eyebrow')} title={t('philosophy.hero.heading')} body={t('philosophy.hero.sub')} img="page.philosophy"/>
      <ReadingProgress/>
      <div className="wrap read-layout">
        <aside><small className="eyebrow">{t('philosophy.contents')}</small><Contents items={items}/><p className="fine read-time">About {minutes} minutes to read</p></aside>
        <div>
          {/* PLAN.md Sprint 3.1 — below 1024px the side list is hidden, so the contents fold open above the text. */}
          {items.length>0&&<details className="contents-mobile"><summary>{t('philosophy.contents')}</summary><Contents items={items}/><p className="fine read-time">About {minutes} minutes to read</p></details>}
          <Article value={body}/>
          <section className="end-cta">
            <div className="end-cta-img"><SlotImage slot="page.philosophyEnd" fill sizes="(max-width:767px) 100vw, 30vw"/></div>
            <div className="end-cta-text"><h2>{t('philosophy.closing.heading')}</h2><div className="actions"><Action href="/listen">{t('philosophy.closing.primary')}</Action><Action quiet href="/courses">{t('philosophy.closing.secondary')}</Action></div><Wellbeing/></div>
          </section>
        </div>
      </div>
    </div>
  }
  return <><Intro label={REVIEW?'Draft for review':undefined} title={isLegalSlug(slug)?t(`legal.${slug}.title`):''} body={t('legal.updated')}/><section className="section narrow"><Article value={body}/><p><Copy s={t('legal.questions')}/></p></section></>
}
