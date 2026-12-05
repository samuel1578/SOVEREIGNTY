import {copy,type CopyKey} from './copy'
// Line-number readers — shims kept for compatibility (PLAN.md Sprint 1.1). New code uses `copy(key)` from ./copy.
export {line,text,article} from './copy-source'
// D14 — Contact joins the main navigation (header, menu and footer Explore).
// 5.5b (D39): a link's address is its fixed slug; its label is copy and may be edited. Never build an href from a label.
export type NavLink={slug:string;href:string;label:CopyKey}
const link=(slug:string,label:CopyKey,href='/'+slug):NavLink=>({slug,href,label})
export const navLinks:NavLink[]=[link('philosophy','nav.philosophy'),link('listen','nav.listen'),link('courses','nav.courses'),link('coaching','nav.coaching'),link('about','nav.about'),link('contact','nav.contact')]
export const memberLinks:NavLink[]=[link('sign-in','footer.members.signIn'),link('library','footer.members.library','/account/library'),link('account','footer.members.account')]
export const legalLinks:NavLink[]=[link('privacy','legal.link.privacy'),link('terms','legal.link.terms'),link('disclaimer','legal.link.disclaimer'),link('refunds','legal.link.refunds')]
/** The legal page slugs and the copy key of each page's title. */
export const LEGAL_SLUGS=['privacy','terms','disclaimer','refunds'] as const
export type LegalSlug=typeof LEGAL_SLUGS[number]
export const isLegalSlug=(s:string):s is LegalSlug=>(LEGAL_SLUGS as readonly string[]).includes(s)
export const legalTitle=(s:LegalSlug)=>copy(`legal.${s}.title`)
export const brand='Reset to Sovereignty'
export const price=(v:number|null)=>v===null?'£[PRICE]':new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP'}).format(v/100)
export const time=(v:number)=>`${Math.floor(v/60).toString().padStart(2,'0')}:${Math.floor(v%60).toString().padStart(2,'0')}`
export const titles:Record<string,[string,string]>={philosophy:[copy('philosophy.seo.title'),copy('philosophy.seo.description')],about:[copy('about.seo.title'),copy('about.seo.description')],listen:[copy('listen.seo.title'),copy('listen.seo.description')],coaching:[copy('coaching.seo.title'),copy('coaching.seo.description')],courses:[copy('courses.seo.title'),copy('courses.seo.description')],contact:[copy('contact.seo.title'),copy('contact.seo.description')]}
export const pages:Record<string,string>={home:copy('home.welcome'),philosophy:copy('philosophy.body'),about:copy('about.body'),privacy:copy('legal.privacy'),terms:copy('legal.terms'),disclaimer:copy('legal.disclaimer'),refunds:copy('legal.refunds')}

/** Stable anchor id for a section heading (Philosophy contents ↔ Article headings). */
export const headingId=(title:string)=>'section-'+title.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')
