// PLAN.md Sprint 1.1 — named copy keys. Components read copy with `copy('home.welcome')`, never by
// docs/content.md line number, so inserting the client's longer originals can't shift other text.
//
// Each entry holds its value. Most are still mapped from their current content.md line (via copy-source)
// so the site renders exactly as before; a client original replaces that mapping with a literal string.
//   verbatim: the client's own words. They must match lib/copy.verbatim.json exactly (tests/verbatim.test.ts).
//   pending:  why the value is not final yet (awaiting her original, her confirmation, …).
// Never invent client copy: a verbatim key whose original hasn't arrived keeps its current value
// (or '' for a slot that isn't rendered yet) and says so in `pending`.
//
// PLAN.md Sprint 5.5b step 1 (D39) — the registry. Every entry also says where it lives and how it may be edited:
//   label     what the editor calls it ("Welcome text")
//   page      the page it is published with (publish_page(page), migration 0006); `global` is header, footer and nav
//   section   the part of the page, for grouping in the editor
//   kind      text (one line) | longtext (a paragraph) | markdown (an article) | seo (title or description)
//   maxLength the most characters an edit may have (the database also caps every value, 0006)
//   required  an edit can't be published empty
//   editable  false: error and system messages, admin UI text, and values the database depends on
// Keys never change once copy is editable (rule in PLAN.md 5.5b): renaming or splitting one needs a migration that moves
// its site_copy rows and revisions.
import {text,line,article} from './copy-source'

export type CopyKind='text'|'longtext'|'markdown'|'seo'
export const COPY_PAGES=['global','home','philosophy','about','listen','courses','coaching','contact','sign-in','privacy','terms','disclaimer','refunds','admin'] as const
export type CopyPage=typeof COPY_PAGES[number]
export type CopyEntry={
  value:string;label:string;page:CopyPage;section:string;kind:CopyKind;maxLength:number
  required?:true;editable?:false;verbatim?:true;pending?:string
}

const AWAITING_ORIGINAL='Awaiting her original text (PLAN.md open question 1).'
/** Gate 1 (10 Dec 2026): text the developer added for an empty or neutral state. Not hers yet: she approves or replaces it. */
const AWAITING_APPROVAL='New text added in Gate 1 (10 Dec 2026) for an empty or neutral state: awaiting the client’s approval.'
const MAX:Record<CopyKind,number>={text:300,longtext:2000,markdown:50_000,seo:300}
type Extra=Partial<Pick<CopyEntry,'required'|'editable'|'verbatim'|'pending'|'maxLength'>>
/** One registry entry. */
const e=(page:CopyPage,section:string,kind:CopyKind,label:string,value:string,x:Extra={}):CopyEntry=>({value,label,page,section,kind,maxLength:MAX[kind],...x})
/** Not editable in the site editor (system and admin text, or a value the database checks). */
const fixed=(page:CopyPage,section:string,label:string,value:string):CopyEntry=>e(page,section,'text',label,value,{editable:false})
/** "**Label** Body" source lines (courses steps and FAQ) — split once, here, into their two keys. */
const part=(n:number,i:1|2)=>(line(n).split('**')[i]??'').trim()
const listItem=(n:number,i:number)=>(text(n).split(' · ')[i]??'').trim()

export const COPY={
  // --- Global: header, nav, footer ------------------------------------------------
  // Nav labels are editable; their addresses are fixed slugs in lib/editorial.ts (never built from a label).
  'nav.philosophy':e('global','nav','text','Menu: Philosophy','Philosophy',{required:true,maxLength:40}),
  'nav.listen':e('global','nav','text','Menu: Listen','Listen',{required:true,maxLength:40}),
  'nav.courses':e('global','nav','text','Menu: Courses','Courses',{required:true,maxLength:40}),
  'nav.coaching':e('global','nav','text','Menu: Coaching','Coaching',{required:true,maxLength:40}),
  'nav.about':e('global','nav','text','Menu: About','About',{required:true,maxLength:40}),
  'nav.contact':e('global','nav','text','Menu: Contact','Contact',{required:true,maxLength:40}),
  'footer.descriptor':e('global','footer','longtext','Footer description',text(35)),
  'footer.heading.explore':e('global','footer','text','Footer heading: Explore','Explore',{maxLength:40}),
  'footer.heading.members':e('global','footer','text','Footer heading: Members','Members',{maxLength:40}),
  'footer.heading.legal':e('global','footer','text','Footer heading: Legal','Legal',{maxLength:40}),
  'footer.heading.contact':e('global','footer','text','Footer heading: Contact','Contact',{maxLength:40}),
  'footer.members.signIn':e('global','footer','text','Footer link: Sign in','Sign in',{required:true,maxLength:40}),
  'footer.members.library':e('global','footer','text','Footer link: My library','My library',{required:true,maxLength:40}),
  'footer.members.account':e('global','footer','text','Footer link: Account','Account',{required:true,maxLength:40}),
  'footer.contactEmail':e('global','footer','text','Footer contact email','[CONTACT EMAIL]'),
  'footer.social':e('global','footer','text','Footer social links','[SOCIAL LINKS — Instagram / YouTube / other, client to confirm]'),
  'footer.copyright':e('global','footer','text','Copyright line','© [YEAR] Reset to Sovereignty. All rights reserved.'),
  'legal.link.privacy':e('global','footer','text','Footer link: Privacy','Privacy',{required:true,maxLength:40}),
  'legal.link.terms':e('global','footer','text','Footer link: Terms','Terms',{required:true,maxLength:40}),
  'legal.link.disclaimer':e('global','footer','text','Footer link: Disclaimer','Disclaimer',{required:true,maxLength:40}),
  'legal.link.refunds':e('global','footer','text','Footer link: Refunds','Refunds',{required:true,maxLength:40}),

  // --- Home -----------------------------------------------------------------
  'home.seo.title':e('home','seo','seo','Search title',text(78)),
  'home.seo.description':e('home','seo','seo','Search description',text(79)),
  'home.welcome':e('home','welcome','markdown','Welcome text',text(90),{verbatim:true,pending:AWAITING_ORIGINAL}),
  'home.listen.heading':e('home','listen','text','Free audio heading',text(120)),
  'home.listen.body':e('home','listen','longtext','Free audio text',text(121)),
  'home.philosophy.heading':e('home','philosophy','text','Philosophy heading','You are not the avatar.'),
  // Teaser body (content.md:114 was never rendered). Empty until her text arrives; Home renders nothing then.
  'home.philosophy.teaser':e('home','philosophy','longtext','Philosophy teaser','',{verbatim:true,pending:AWAITING_ORIGINAL}),
  'home.philosophy.quote':e('home','philosophy','text','Philosophy quote','"The avatar is content. You are the context."',{verbatim:true,pending:AWAITING_ORIGINAL}),
  'home.courses.heading':e('home','courses','text','Courses heading',text(128)),
  'home.courses.body':e('home','courses','longtext','Courses text',text(129)),
  // C3 — her exact coaching card copy (client feedback, 26–28 Nov 2026).
  'coaching.card.heading':e('home','coaching','text','Coaching card heading','Book for 1 on 1 coaching',{verbatim:true}),
  'coaching.card.body':e('home','coaching','longtext','Coaching card text','As a coaching participant, you receive focused, individualized support to navigate real-life choices on your own terms.',{verbatim:true}),
  'home.coaching.cta':e('home','coaching','text','Coaching button','Book a session',{required:true,maxLength:60}),
  // Rewords her welcome sentence (PLAN.md Sprint 1.1 row 3).
  'home.closing':e('home','closing','longtext','Closing line',text(141),{verbatim:true,pending:AWAITING_ORIGINAL}),
  // PLAN.md Sprint 5.5c — the home page's buttons, eyebrows and notes, moved from components/home.tsx (same text).
  // Button addresses are fixed in the component; only the label is copy.
  'home.welcome.primary':e('home','welcome','text','Welcome: main button','Start listening — free',{required:true,maxLength:40}),
  'home.welcome.secondary':e('home','welcome','text','Welcome: second button','Read the philosophy',{required:true,maxLength:40}),
  'home.listen.eyebrow':e('home','listen','text','Free audio: small heading','Listen now · free',{maxLength:40}),
  'home.listen.all':e('home','listen','text','Free audio: button','See all free audio',{required:true,maxLength:40}),
  'home.philosophy.eyebrow':e('home','philosophy','text','Philosophy: small heading','The philosophy',{maxLength:40}),
  'home.philosophy.cta':e('home','philosophy','text','Philosophy: button','Read the full philosophy',{required:true,maxLength:40}),
  'home.courses.eyebrow':e('home','courses','text','Courses: small heading','Courses',{maxLength:40}),
  'home.courses.cta':e('home','courses','text','Courses: button','View the tiers',{required:true,maxLength:40}),
  'home.courses.note':e('home','courses','text','Courses: price note','Prices in GBP. Tax is calculated at checkout.',{maxLength:120}),
  'home.coaching.eyebrow':e('home','coaching','text','Coaching: small heading','1:1 coaching',{maxLength:40}),
  'home.closing.heading':e('home','closing','text','Closing heading (each word on its own)','Unplug. Remember. Return.',{required:true,maxLength:60}),
  'home.closing.cta':e('home','closing','text','Closing button','Start listening — free',{required:true,maxLength:40}),

  // --- Philosophy -----------------------------------------------------------
  'philosophy.seo.title':e('philosophy','seo','seo','Search title',text(148)),
  'philosophy.seo.description':e('philosophy','seo','seo','Search description',text(149)),
  'philosophy.hero.heading':e('philosophy','hero','text','Heading',text(151),{required:true}),
  // Truncated version of her closing line (content.md:188) — PLAN.md Sprint 1.1 row 6.
  'philosophy.hero.sub':e('philosophy','hero','longtext','Subheading',text(152),{verbatim:true,pending:AWAITING_ORIGINAL}),
  'philosophy.body':e('philosophy','body','markdown','Article',article(156,188),{verbatim:true,pending:AWAITING_ORIGINAL,required:true}),
  'philosophy.closing.heading':e('philosophy','closing','text','Closing heading','Explore the Audio Sessions'),
  // PLAN.md Sprint 5.5c — moved from components/reading.tsx (same text).
  'philosophy.hero.eyebrow':e('philosophy','hero','text','Small heading','The philosophy',{maxLength:40}),
  'philosophy.contents':e('philosophy','contents','text','Contents heading','In this piece',{maxLength:40}),
  'philosophy.closing.primary':e('philosophy','closing','text','Closing: main button','Start listening — free',{required:true,maxLength:40}),
  'philosophy.closing.secondary':e('philosophy','closing','text','Closing: second button','View the course tiers',{required:true,maxLength:40}),

  // --- About ----------------------------------------------------------------
  'about.seo.title':e('about','seo','seo','Search title',text(200)),
  'about.seo.description':e('about','seo','seo','Search description',text(201)),
  'about.hero.sub':e('about','hero','longtext','Subheading',text(204)),
  'about.body':e('about','body','markdown','Article',article(207,209),{verbatim:true,pending:AWAITING_ORIGINAL,required:true}),
  // PLAN.md Sprint 5.5c — moved from components/reading.tsx (same text).
  'about.hero.eyebrow':e('about','hero','text','Small heading','About',{maxLength:40}),
  'about.hero.heading':e('about','hero','text','Heading','About',{required:true,maxLength:80}),
  'about.cta.primary':e('about','buttons','text','Main button','Book a 1:1 session',{required:true,maxLength:40}),
  'about.cta.secondary':e('about','buttons','text','Second button','Start listening — free',{required:true,maxLength:40}),

  // --- Listen ---------------------------------------------------------------
  'listen.seo.title':e('listen','seo','seo','Search title',text(216)),
  'listen.seo.description':e('listen','seo','seo','Search description',text(217)),
  'listen.intro':e('listen','intro','longtext','Introduction',text(220)),
  'listen.empty':e('listen','intro','longtext','Text when there is no audio',text(224)),

  // --- Courses ----------------------------------------------------------------
  'courses.seo.title':e('courses','seo','seo','Search title',text(248)),
  'courses.seo.description':e('courses','seo','seo','Search description',text(249)),
  'courses.hero.heading':e('courses','hero','text','Heading',text(128),{required:true}),
  'courses.hero.body':e('courses','hero','longtext','Introduction',text(252)),
  'courses.step.1.label':e('courses','steps','text','Step 1 title',part(254,1)),
  'courses.step.1.body':e('courses','steps','longtext','Step 1 text',part(254,2)),
  'courses.step.2.label':e('courses','steps','text','Step 2 title',part(255,1)),
  'courses.step.2.body':e('courses','steps','longtext','Step 2 text',part(255,2)),
  'courses.step.3.label':e('courses','steps','text','Step 3 title',part(256,1)),
  'courses.step.3.body':e('courses','steps','longtext','Step 3 text',part(256,2)),
  'courses.faq.1.question':e('courses','faq','text','Question 1',part(260,1)),
  'courses.faq.1.answer':e('courses','faq','longtext','Answer 1',part(260,2)),
  'courses.faq.2.question':e('courses','faq','text','Question 2',part(261,1)),
  'courses.faq.2.answer':e('courses','faq','longtext','Answer 2',part(261,2)),
  'courses.faq.3.question':e('courses','faq','text','Question 3',part(262,1)),
  'courses.faq.3.answer':e('courses','faq','longtext','Answer 3',part(262,2)),
  'courses.faq.4.question':e('courses','faq','text','Question 4',part(263,1)),
  'courses.faq.4.answer':e('courses','faq','longtext','Answer 4',part(263,2)),
  'courses.faq.5.question':e('courses','faq','text','Question 5',part(264,1)),
  'courses.faq.5.answer':e('courses','faq','longtext','Answer 5',part(264,2)),
  'courses.faq.6.question':e('courses','faq','text','Question 6',part(265,1)),
  'courses.faq.6.answer':e('courses','faq','longtext','Answer 6',part(265,2)),
  // Gate 1 — empty and neutral states (docs/reports/member-live-test-2026-12-10.md S2-S4, B2).
  'courses.empty':e('courses','empty states','text','No tiers published yet','No course tiers are available yet. Please check back soon.',{pending:AWAITING_APPROVAL}),
  'courses.checkout.none.heading':e('courses','checkout','text','Checkout page without a payment: heading','Nothing to confirm here',{pending:AWAITING_APPROVAL}),
  'courses.checkout.none.body':e('courses','checkout','longtext','Checkout page without a payment: text','There’s no payment waiting to be confirmed on this page.',{pending:AWAITING_APPROVAL}),

  // --- Coaching page ----------------------------------------------------------
  'coaching.seo.title':e('coaching','seo','seo','Search title',text(298)),
  'coaching.seo.description':e('coaching','seo','seo','Search description',text(299)),
  // The /coaching hero keeps its current heading until she answers (PLAN.md Sprint 1.2).
  'coaching.hero.heading':e('coaching','hero','text','Heading',text(135),{required:true}),
  'coaching.intro':e('coaching','intro','markdown','Introduction',text(302)),
  'coaching.booking.body':e('coaching','booking','longtext','Booking text',text(309)),
  // PLAN.md Sprint 5.5c — moved from components/coaching.tsx (same text). The booking link itself is a coaching setting.
  'coaching.hero.eyebrow':e('coaching','hero','text','Small heading','1:1 coaching',{maxLength:40}),
  'coaching.hero.cta':e('coaching','hero','text','Button','Choose a time',{required:true,maxLength:40}),
  'coaching.step.1.label':e('coaching','steps','text','Step 1 title','Choose a time',{maxLength:40}),
  'coaching.step.1.body':e('coaching','steps','text','Step 1 text','Times show in your own time zone.',{maxLength:120}),
  'coaching.step.2.label':e('coaching','steps','text','Step 2 title','Pay securely',{maxLength:40}),
  'coaching.step.2.body':e('coaching','steps','text','Step 2 text','In GBP, when you book.',{maxLength:120}),
  'coaching.step.3.label':e('coaching','steps','text','Step 3 title','Meet',{maxLength:40}),
  'coaching.step.3.body':e('coaching','steps','text','Step 3 text','Confirmation and reminders by email.',{maxLength:120}),
  'coaching.booking.eyebrow':e('coaching','booking','text','Booking: small heading','Booking',{maxLength:40}),
  'coaching.booking.heading':e('coaching','booking','text','Booking: heading','Choose a time',{required:true,maxLength:80}),

  // --- Sign-in / sign-up --------------------------------------------------------
  'signIn.intro':e('sign-in','intro','longtext','Sign-in introduction',text(320)),
  'signIn.smallPrint':e('sign-in','intro','longtext','Sign-in small print',text(325)),
  'auth.panel.heading':e('sign-in','panel','text','Side panel heading','You are not the avatar.'),
  'auth.panel.sub':e('sign-in','panel','text','Side panel line','Unplug. Remember. Return.'),
  // Pending client confirmation of the exact wording (PLAN.md open question 4).
  'onboarding.preferredName.label':e('sign-in','sign-up','text','Question: preferred name','What should we call you?',{required:true,pending:'Awaiting her confirmation of the exact wording (open question 4).'}),
  // Pending client confirmation of the exact wording (PLAN.md open question 5).
  'onboarding.broughtYou.label':e('sign-in','sign-up','text','Question: what brought you','What brought you to Reset to Sovereignty?',{required:true,pending:'Awaiting her confirmation of the exact wording (open question 5).'}),

  // --- Legal --------------------------------------------------------------------
  // D39 — legal pages are edited like any other page (not owner-only); only the owner publishes, as everywhere.
  'legal.privacy.title':e('privacy','heading','text','Title','Privacy Policy',{required:true,maxLength:120}),
  'legal.privacy':e('privacy','body','markdown','Policy text',article(347,354),{required:true}),
  'legal.terms.title':e('terms','heading','text','Title','Terms of Use',{required:true,maxLength:120}),
  'legal.terms':e('terms','body','markdown','Terms text',article(357,364),{required:true}),
  'legal.disclaimer.title':e('disclaimer','heading','text','Title','Disclaimer',{required:true,maxLength:120}),
  'legal.disclaimer':e('disclaimer','body','markdown','Disclaimer text',line(367),{required:true}),
  'legal.refunds.title':e('refunds','heading','text','Title','Refund Policy',{required:true,maxLength:120}),
  'legal.refunds':e('refunds','body','markdown','Refund policy text',article(370,373),{required:true}),
  // Shared by the four legal pages; published with the global page (header and footer text).
  'legal.updated':e('global','legal','text','Legal pages: last updated line','Last updated: [DATE]'),
  'legal.questions':e('global','legal','text','Legal pages: questions line','Questions? Email [CONTACT EMAIL].'),

  // --- Admin text size (D13) — admin UI, not edited in the site editor ----------------
  'admin.textSize.title':fixed('admin','text size','Text size prompt title',text(558)),
  'admin.textSize.body':fixed('admin','text size','Text size prompt text',text(559)),
  'admin.textSize.options':fixed('admin','text size','Text size options',text(560)),
  'admin.textSize.sample':fixed('admin','text size','Text size sample',text(561)),
  'admin.textSize.save':fixed('admin','text size','Text size save',text(562)),
  'admin.textSize.menu':fixed('admin','text size','Text size menu entry',text(563)),

  // --- Contact (D14) ------------------------------------------------------------
  'contact.seo.title':e('contact','seo','seo','Search title',text(569)),
  'contact.seo.description':e('contact','seo','seo','Search description',text(570)),
  'contact.heading':e('contact','form','text','Heading',text(572),{required:true}),
  'contact.body':e('contact','form','longtext','Introduction',text(573)),
  'contact.field.name':e('contact','form','text','Field label: name',text(574),{required:true,maxLength:60}),
  'contact.field.email':e('contact','form','text','Field label: email',text(575),{required:true,maxLength:60}),
  'contact.field.topic':e('contact','form','text','Field label: topic',text(576),{required:true,maxLength:60}),
  // The topics are stored with each message and checked by the database word for word (0002), so they aren't editable
  // until messages store a topic id instead of its text.
  'contact.topic.1':fixed('contact','form','Topic 1',listItem(577,0)),
  'contact.topic.2':fixed('contact','form','Topic 2',listItem(577,1)),
  'contact.topic.3':fixed('contact','form','Topic 3',listItem(577,2)),
  'contact.topic.4':fixed('contact','form','Topic 4',listItem(577,3)),
  'contact.field.message':e('contact','form','text','Field label: message',text(578),{required:true,maxLength:60}),
  'contact.privacy':e('contact','form','longtext','Privacy note',text(579)),
  'contact.send':e('contact','form','text','Send button',text(580),{required:true,maxLength:40}),
  'contact.sending':fixed('contact','form','Sending…',text(581)),
  // content.md:335 (global error copy) — the rate-limit refusal (PLAN.md Sprint 5.1).
  'error.tooMany':fixed('global','errors','Too many attempts',line(335).replace(/^.*?`|`$/g,'')),
  'contact.error.name':fixed('contact','errors','Error: name',text(582)),
  'contact.error.email':fixed('contact','errors','Error: email',text(583)),
  'contact.error.topic':fixed('contact','errors','Error: topic',text(584)),
  'contact.error.message':fixed('contact','errors','Error: message',text(585)),
  'contact.error.tooLong':fixed('contact','errors','Error: too long',text(586)),
  'contact.error.notSent':fixed('contact','errors','Error: not sent',text(587)),
  'contact.success.heading':e('contact','success','text','Sent: heading',text(588),{required:true}),
  'contact.success.body':e('contact','success','longtext','Sent: text',text(589)),
  'contact.sendAnother':e('contact','success','text','Sent: send another',text(590),{required:true,maxLength:60}),
  'contact.directEmail':e('contact','form','longtext','Direct email line',text(591)),
  'contact.careNote':e('contact','form','longtext','Care note',text(592)),

  // --- Admin messages (D14) — admin UI ------------------------------------------
  'admin.messages.heading':fixed('admin','messages','Messages heading',text(596)),
  'admin.messages.tab.new':fixed('admin','messages','Tab: new',listItem(597,0)),
  'admin.messages.tab.read':fixed('admin','messages','Tab: read',listItem(597,1)),
  'admin.messages.tab.archived':fixed('admin','messages','Tab: archived',listItem(597,2)),
  'admin.messages.column.from':fixed('admin','messages','Column: from',listItem(598,0)),
  'admin.messages.column.topic':fixed('admin','messages','Column: topic',listItem(598,1)),
  'admin.messages.column.received':fixed('admin','messages','Column: received',listItem(598,2)),
  'admin.messages.column.status':fixed('admin','messages','Column: status',listItem(598,3)),
  'admin.messages.empty':fixed('admin','messages','Empty inbox',text(599)),
  'admin.messages.reply':fixed('admin','messages','Reply',text(600)),
  'admin.messages.markRead':fixed('admin','messages','Mark as read',listItem(601,0)),
  'admin.messages.markUnread':fixed('admin','messages','Mark as unread',listItem(601,1)),
  'admin.messages.archive':fixed('admin','messages','Archive',listItem(602,0)),
  'admin.messages.restore':fixed('admin','messages','Move back to inbox',listItem(602,1)),
  'admin.messages.back':fixed('admin','messages','Back link',text(603)),
} satisfies Record<string,CopyEntry>

export type CopyKey=keyof typeof COPY
const entry=(k:CopyKey):CopyEntry=>COPY[k]
/** The code default of a named copy key. Since 5.5b this is also `defaultCopy`: published edits are read per page. */
export const copy=(k:CopyKey):string=>entry(k).value
export const defaultCopy=copy
export const isVerbatim=(k:CopyKey)=>entry(k).verbatim===true
export const copyKeys=Object.keys(COPY) as CopyKey[]
export const verbatimKeys=copyKeys.filter(isVerbatim)
/** Keys whose value is not final (awaiting her original or her confirmation), with the reason. */
export const pendingKeys=copyKeys.flatMap(k=>{const p=entry(k).pending;return p?[{key:k,reason:p}]:[]})
/** The registry entry of a key (label, page, kind, limits), for the editor and the server-side checks (D39 §6). */
export const copyEntry=(k:CopyKey):CopyEntry=>entry(k)
export const isCopyKey=(k:string):k is CopyKey=>Object.hasOwn(COPY,k)
/** Keys a person may edit, by page. */
export const editableKeys=(page?:CopyPage)=>copyKeys.filter(k=>entry(k).editable!==false&&(!page||entry(k).page===page))
/** The key format the database also checks (0006): lower-camel segments joined by dots. */
export const COPY_KEY_PATTERN=/^[a-z][a-zA-Z0-9]*(\.[a-zA-Z0-9]+)+$/
/** Pages whose copy can be edited and published (migration 0006 checks the same list). */
export const EDITABLE_PAGES=COPY_PAGES.filter(p=>p!=='admin') as Exclude<CopyPage,'admin'>[]
export type EditablePage=Exclude<CopyPage,'admin'>
export const isEditablePage=(p:string):p is EditablePage=>(EDITABLE_PAGES as string[]).includes(p)

// ---------- Reading copy (D39 §3) --------------------------------------------------------------------------------
/** A page's copy: its keys with the published edits on top of the code defaults. Plain data, so it can be passed to
 *  client components and cached. */
export type CopyMap=Partial<Record<CopyKey,string>>
/** The reader components use: a key from the map, or its code default when the map doesn't hold it. */
export type CopyText=(k:CopyKey)=>string
export const textOf=(m:CopyMap):CopyText=>k=>m[k]??COPY[k].value
/** The code defaults of one page (what every page shows while site_copy is empty). */
export const defaultPageCopy=(page:CopyPage):CopyMap=>Object.fromEntries(copyKeys.filter(k=>COPY[k].page===page).map(k=>[k,COPY[k].value]))

// ---------- Checking an edit (D39 §6) ----------------------------------------------------------------------------
// The server action runs these before saving; the database also checks the hard cap and the key format (0006).
const HTML=/<\/?[a-zA-Z!?]/
const LINK=/\]\(\s*<?([^)\s>]*)/g
/** Why a draft value can't be saved, or null. A null value (back to the code default) is always allowed. */
export function copyValueError(k:CopyKey,v:string|null):string|null{
  const e=COPY[k] as CopyEntry
  if(e.editable===false)return 'This text can’t be edited here.'
  if(v===null)return null
  if(v.length>e.maxLength)return `Keep this to ${e.maxLength.toLocaleString('en-GB')} characters or fewer.`
  if((e.kind==='text'||e.kind==='seo')&&/[\r\n]/.test(v))return 'Keep this on one line.'
  if(HTML.test(v))return 'HTML isn’t allowed here. Use plain text or Markdown.'
  for(const m of v.matchAll(LINK)){
    const u=m[1]
    if(!((u.startsWith('/')&&!u.startsWith('//'))||u.startsWith('https://')))return 'Links must start with / (a page on this site) or https://.'
  }
  return null
}
/** Why a draft can't be published, or null: a required key can't go live empty. */
export function copyPublishError(k:CopyKey,draft:string|null):string|null{
  return (COPY[k] as CopyEntry).required&&draft!==null&&!draft.trim()?'This can’t be empty.':null
}

// ---------- Pointing at a field (Images publish, D53) -------------------------------------------------------------
/** The id of a key's input in Site text, so a link can land on it: home.hero.title → copy-home-hero-title. */
export const copyFieldId=(k:string)=>'copy-'+k.replace(/\./g,'-')
export type BlockingField={key:CopyKey;label:string;section:string;why:string;href:string}
/** A refused publish's field errors as the text fields that stopped it, each with a link to it in Site text.
 *  Keys that aren't copy keys are left out (other fields stay with the error message). */
export function blockingFields(fieldErrors:Record<string,string>|undefined):BlockingField[]{
  return Object.entries(fieldErrors??{}).flatMap(([k,why])=>{
    if(!isCopyKey(k))return []
    const e=entry(k)
    return [{key:k,label:e.label,section:e.section,why,href:`/admin/text/${e.page}#${copyFieldId(k)}`}]
  })
}
