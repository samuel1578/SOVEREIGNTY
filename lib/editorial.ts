import type {CopyKey,CopyPage} from './copy'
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
/** A legal page's title key (its text comes from the page's copy). */
export const legalTitleKey=(s:LegalSlug)=>`legal.${s}.title` as const
export const brand='Reset to Sovereignty'
export const price=(v:number|null)=>v===null?'£[PRICE]':new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP'}).format(v/100)
export const time=(v:number)=>`${Math.floor(v/60).toString().padStart(2,'0')}:${Math.floor(v%60).toString().padStart(2,'0')}`
/** Pages whose search title and description are copy keys (`<page>.seo.title`, `<page>.seo.description`). */
export const SEO_PAGES=['philosophy','about','listen','coaching','courses','contact'] as const
export type SeoPage=typeof SEO_PAGES[number]
export const isSeoPage=(s:string):s is SeoPage=>(SEO_PAGES as readonly string[]).includes(s)
/** PLAN.md Sprint 5.5b (D39 §3) — the copy page each public route reads, beside `global`. Sign-up shares sign-in's.
 *  Gate 1 B2 — /checkout/success reads `courses` (its neutral state's text lives there, with the rest of purchasing). */
const ROUTE_COPY:Record<string,CopyPage>={philosophy:'philosophy',about:'about',listen:'listen',courses:'courses',checkout:'courses',coaching:'coaching',
  contact:'contact','sign-in':'sign-in','sign-up':'sign-in',privacy:'privacy',terms:'terms',disclaimer:'disclaimer',refunds:'refunds'}
export const routeCopyPage=(area:string):CopyPage|undefined=>Object.hasOwn(ROUTE_COPY,area)?ROUTE_COPY[area]:undefined

/** Stable anchor id for a section heading (Philosophy contents ↔ Article headings). */
export const headingId=(title:string)=>'section-'+title.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')
