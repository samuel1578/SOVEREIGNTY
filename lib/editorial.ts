import {copy} from './copy'
// Line-number readers — shims kept for compatibility (PLAN.md Sprint 1.1). New code uses `copy(key)` from ./copy.
export {line,text,article} from './copy-source'
// D14 — Contact joins the main navigation (header, menu and footer Explore).
export const nav=['Philosophy','Listen','Courses','Coaching','About','Contact']
export const legal=['Privacy','Terms','Disclaimer','Refunds']
export const brand='Reset to Sovereignty'
export const price=(v:number|null)=>v===null?'£[PRICE]':new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP'}).format(v/100)
export const time=(v:number)=>`${Math.floor(v/60).toString().padStart(2,'0')}:${Math.floor(v%60).toString().padStart(2,'0')}`
export const titles:Record<string,[string,string]>={philosophy:[copy('philosophy.seo.title'),copy('philosophy.seo.description')],about:[copy('about.seo.title'),copy('about.seo.description')],listen:[copy('listen.seo.title'),copy('listen.seo.description')],coaching:[copy('coaching.seo.title'),copy('coaching.seo.description')],courses:[copy('courses.seo.title'),copy('courses.seo.description')],contact:[copy('contact.seo.title'),copy('contact.seo.description')]}
export const legalNames:Record<string,string>={privacy:'Privacy Policy',terms:'Terms of Use',disclaimer:'Disclaimer',refunds:'Refund Policy'}
export const pages:Record<string,string>={home:copy('home.welcome'),philosophy:copy('philosophy.body'),about:copy('about.body'),privacy:copy('legal.privacy'),terms:copy('legal.terms'),disclaimer:copy('legal.disclaimer'),refunds:copy('legal.refunds')}

/** Stable anchor id for a section heading (Philosophy contents ↔ Article headings). */
export const headingId=(title:string)=>'section-'+title.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')
