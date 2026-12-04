// PLAN.md Sprint 1.1 — named copy keys. Components read copy with `copy('home.welcome')`, never by
// docs/content.md line number, so inserting the client's longer originals can't shift other text.
//
// Each entry holds its value. Most are still mapped from their current content.md line (via copy-source)
// so the site renders exactly as before; a client original replaces that mapping with a literal string.
//   verbatim: the client's own words. They must match lib/copy.verbatim.json exactly (tests/verbatim.test.ts).
//   pending:  why the value is not final yet (awaiting her original, her confirmation, …).
// Never invent client copy: a verbatim key whose original hasn't arrived keeps its current value
// (or '' for a slot that isn't rendered yet) and says so in `pending`.
import {text,line,article} from './copy-source'

export type CopyEntry={value:string;verbatim?:true;pending?:string}

const AWAITING_ORIGINAL='Awaiting her original text (PLAN.md open question 1).'

export const COPY={
  // --- Global ---------------------------------------------------------------
  'footer.descriptor':{value:text(35)},

  // --- Home -----------------------------------------------------------------
  'home.seo.title':{value:text(78)},
  'home.seo.description':{value:text(79)},
  'home.welcome':{value:text(90),verbatim:true,pending:AWAITING_ORIGINAL},
  'home.listen.heading':{value:text(120)},
  'home.listen.body':{value:text(121)},
  'home.philosophy.heading':{value:'You are not the avatar.'},
  // Teaser body (content.md:114 was never rendered). Empty until her text arrives; Home renders nothing then.
  'home.philosophy.teaser':{value:'',verbatim:true,pending:AWAITING_ORIGINAL},
  'home.philosophy.quote':{value:'"The avatar is content. You are the context."',verbatim:true,pending:AWAITING_ORIGINAL},
  'home.courses.heading':{value:text(128)},
  'home.courses.body':{value:text(129)},
  // C3 — her exact coaching card copy (client feedback, 26–28 Nov 2026).
  'coaching.card.heading':{value:'Book for 1 on 1 coaching',verbatim:true},
  'coaching.card.body':{value:'As a coaching participant, you receive focused, individualized support to navigate real-life choices on your own terms.',verbatim:true},
  // Rewords her welcome sentence (PLAN.md Sprint 1.1 row 3).
  'home.closing':{value:text(141),verbatim:true,pending:AWAITING_ORIGINAL},

  // --- Philosophy -----------------------------------------------------------
  'philosophy.seo.title':{value:text(148)},
  'philosophy.seo.description':{value:text(149)},
  'philosophy.hero.heading':{value:text(151)},
  // Truncated version of her closing line (content.md:188) — PLAN.md Sprint 1.1 row 6.
  'philosophy.hero.sub':{value:text(152),verbatim:true,pending:AWAITING_ORIGINAL},
  'philosophy.body':{value:article(156,188),verbatim:true,pending:AWAITING_ORIGINAL},
  'philosophy.closing.heading':{value:'Explore the Audio Sessions'},

  // --- About ----------------------------------------------------------------
  'about.seo.title':{value:text(200)},
  'about.seo.description':{value:text(201)},
  'about.hero.sub':{value:text(204)},
  'about.body':{value:article(207,209),verbatim:true,pending:AWAITING_ORIGINAL},

  // --- Listen ---------------------------------------------------------------
  'listen.seo.title':{value:text(216)},
  'listen.seo.description':{value:text(217)},
  'listen.intro':{value:text(220)},
  'listen.empty':{value:text(224)},

  // --- Courses (raw lines are split on '**' by the component: "**Label** Body") ---
  'courses.seo.title':{value:text(248)},
  'courses.seo.description':{value:text(249)},
  'courses.hero.heading':{value:text(128)},
  'courses.hero.body':{value:text(252)},
  'courses.step.1':{value:line(254)},
  'courses.step.2':{value:line(255)},
  'courses.step.3':{value:line(256)},
  'courses.faq.1':{value:line(260)},
  'courses.faq.2':{value:line(261)},
  'courses.faq.3':{value:line(262)},
  'courses.faq.4':{value:line(263)},
  'courses.faq.5':{value:line(264)},
  'courses.faq.6':{value:line(265)},

  // --- Coaching page ----------------------------------------------------------
  'coaching.seo.title':{value:text(298)},
  'coaching.seo.description':{value:text(299)},
  // The /coaching hero keeps its current heading until she answers (PLAN.md Sprint 1.2).
  'coaching.hero.heading':{value:text(135)},
  'coaching.intro':{value:text(302)},
  'coaching.booking.body':{value:text(309)},

  // --- Sign-in / sign-up --------------------------------------------------------
  'signIn.intro':{value:text(320)},
  'signIn.smallPrint':{value:text(325)},
  'auth.panel.heading':{value:'You are not the avatar.'},
  'auth.panel.sub':{value:'Unplug. Remember. Return.'},
  // Pending client confirmation of the exact wording (PLAN.md open question 4).
  'onboarding.preferredName.label':{value:'What should we call you?',pending:'Awaiting her confirmation of the exact wording (open question 4).'},
  // Pending client confirmation of the exact wording (PLAN.md open question 5).
  'onboarding.broughtYou.label':{value:'What brought you to Reset to Sovereignty?',pending:'Awaiting her confirmation of the exact wording (open question 5).'},

  // --- Legal --------------------------------------------------------------------
  'legal.privacy':{value:article(347,354)},
  'legal.terms':{value:article(357,364)},
  'legal.disclaimer':{value:line(367)},
  'legal.refunds':{value:article(370,373)},

  // --- Admin text size (D13) ------------------------------------------------------
  'admin.textSize.title':{value:text(558)},
  'admin.textSize.body':{value:text(559)},
  'admin.textSize.options':{value:text(560)},
  'admin.textSize.sample':{value:text(561)},
  'admin.textSize.save':{value:text(562)},
  'admin.textSize.menu':{value:text(563)},

  // --- Contact (D14) ------------------------------------------------------------
  'contact.seo.title':{value:text(569)},
  'contact.seo.description':{value:text(570)},
  'contact.heading':{value:text(572)},
  'contact.body':{value:text(573)},
  'contact.field.name':{value:text(574)},
  'contact.field.email':{value:text(575)},
  'contact.field.topic':{value:text(576)},
  'contact.topics':{value:text(577)},
  'contact.field.message':{value:text(578)},
  'contact.privacy':{value:text(579)},
  'contact.send':{value:text(580)},
  'contact.sending':{value:text(581)},
  // content.md:335 (global error copy) — the rate-limit refusal (PLAN.md Sprint 5.1).
  'error.tooMany':{value:line(335).replace(/^.*?`|`$/g,'')},
  'contact.error.name':{value:text(582)},
  'contact.error.email':{value:text(583)},
  'contact.error.topic':{value:text(584)},
  'contact.error.message':{value:text(585)},
  'contact.error.tooLong':{value:text(586)},
  'contact.error.notSent':{value:text(587)},
  'contact.success.heading':{value:text(588)},
  'contact.success.body':{value:text(589)},
  'contact.sendAnother':{value:text(590)},
  'contact.directEmail':{value:text(591)},
  'contact.careNote':{value:text(592)},

  // --- Admin messages (D14) -----------------------------------------------------
  'admin.messages.heading':{value:text(596)},
  'admin.messages.tabs':{value:text(597)},
  'admin.messages.columns':{value:text(598)},
  'admin.messages.empty':{value:text(599)},
  'admin.messages.reply':{value:text(600)},
  'admin.messages.markRead':{value:text(601)},
  'admin.messages.archive':{value:text(602)},
  'admin.messages.back':{value:text(603)},
} satisfies Record<string,CopyEntry>

export type CopyKey=keyof typeof COPY
const entry=(k:CopyKey):CopyEntry=>COPY[k]
/** The current value of a named copy key. */
export const copy=(k:CopyKey):string=>entry(k).value
export const isVerbatim=(k:CopyKey)=>entry(k).verbatim===true
export const copyKeys=Object.keys(COPY) as CopyKey[]
export const verbatimKeys=copyKeys.filter(isVerbatim)
/** Keys whose value is not final (awaiting her original or her confirmation), with the reason. */
export const pendingKeys=copyKeys.flatMap(k=>{const p=entry(k).pending;return p?[{key:k,reason:p}]:[]})
