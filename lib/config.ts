import {isDemoTarget} from './env-guard.mjs'
// F-04 — fixed at build time: next.config.mjs inlines all three, so a runtime variable can't change them.
// Mocks are off unless explicitly on, and only a local or preview build can have them at all.
const DEMO_BUILD=isDemoTarget(process.env.RTS_BUILD_TARGET)
export const USE_MOCKS=DEMO_BUILD&&process.env.NEXT_PUBLIC_USE_MOCKS==='true'
// D4 — review mode is an explicit flag, independent of NODE_ENV, so previews can be reviewed.
// On the server use `reviewOn()` / `mocksOn()` (lib/runtime-target.ts), which also check the running environment.
export const REVIEW=USE_MOCKS&&process.env.NEXT_PUBLIC_REVIEW==='1'
// F-015 — canonical origin for metadata, sitemap and robots. Never derived from the request Host header.
// Sprint 5.3 — Google sign-in is offered only once the owner has created the Google OAuth client and enabled the
// provider in Supabase (PLAN.md §1a, 👤). Until then the button is hidden with mocks off.
export const GOOGLE_SIGN_IN=process.env.NEXT_PUBLIC_GOOGLE_SIGN_IN==='true'
const int=(v:string|undefined,min:number,max:number,fallback:number)=>{const n=Number(v);return Number.isInteger(n)&&n>=min&&n<=max?n:fallback}
/** The sign-in code's length: Supabase → Authentication → Sign In / Providers → Email → "Email OTP Length" (6–10).
 *  Set NEXT_PUBLIC_AUTH_OTP_LENGTH to the same number; 8 (this project's setting) when unset. */
export const OTP_LENGTH=int(process.env.NEXT_PUBLIC_AUTH_OTP_LENGTH,6,10,8)
/** How long Resend waits: Supabase's minimum interval between emails to one address (Authentication → Rate Limits;
 *  60 s by default). Set NEXT_PUBLIC_AUTH_RESEND_SECONDS if the project's differs. */
export const RESEND_SECONDS=int(process.env.NEXT_PUBLIC_AUTH_RESEND_SECONDS,10,3600,60)
export const SITE_URL=(process.env.NEXT_PUBLIC_SITE_URL||'http://localhost:3000').replace(/\/+$/,'')
// D5 (PLAN.md) — only the owner changes site images until the client decides otherwise.
export const ASSISTANT_CAN_EDIT_IMAGES:boolean=false
// F-02 (PLAN.md open question 6) — only the owner approves, unapproves or replaces the transcript of live content.
export const ASSISTANT_CAN_APPROVE_TRANSCRIPTS:boolean=false
