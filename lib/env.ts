import 'server-only'
import {z} from 'zod'
import {DEPLOY_TARGETS} from './env-guard.mjs'
import {mocksOn} from './runtime-target'

// PLAN.md Sprint 5.1 — the environment contract. Every variable the app reads is listed here and in .env.example
// (tests/env.test.ts keeps the two in step). Values are never logged or put in an error: problems name the variable only.
//
// Required by phase: a variable becomes required once BACKEND_SPRINT reaches the sprint that first needs it, and only
// when mocks are off. Mock mode (local or preview with NEXT_PUBLIC_USE_MOCKS=true) needs none of them.
// DEPLOY_TARGET and the preview credentials are enforced by lib/env-guard.mjs at build and start, as before.

/** Phase 5 sprints in build order (PLAN.md §3). */
export const SPRINTS=['5.1','5.2','5.3','5.4','5.5','5.6','5.7','5.8','5.9a','5.9b','5.10','5.11','5.12','5.13','5.14'] as const
export type Sprint=typeof SPRINTS[number]
/** The latest Phase 5 sprint in the code. Raise it in the commit that finishes each sprint. */
export const BACKEND_SPRINT:Sprint='5.10'

type Rule='target'|'flag'|'otp-length'|'seconds'|'url'|'https-url'|'bucket'|'token'|'email'|'text'|'hops'|'host'|'port'|'bool'|'password'|'guide-token'|'digits'
type Requirement=Sprint|'guard'|'optional'
type Spec={readonly name:string;readonly scope:'public'|'server';readonly secret:boolean;readonly required:Requirement;readonly rule:Rule}
const v=(name:string,scope:Spec['scope'],secret:boolean,required:Requirement,rule:Rule):Spec=>({name,scope,secret,required,rule})

export const ENV=[
  v('NEXT_PUBLIC_SITE_URL','public',false,'5.1','https-url'),
  v('NEXT_PUBLIC_USE_MOCKS','public',false,'optional','flag'),
  v('NEXT_PUBLIC_REVIEW','public',false,'optional','flag'),
  v('NEXT_PUBLIC_GOOGLE_SIGN_IN','public',false,'optional','flag'),
  v('NEXT_PUBLIC_AUTH_OTP_LENGTH','public',false,'optional','otp-length'),
  v('NEXT_PUBLIC_AUTH_RESEND_SECONDS','public',false,'optional','seconds'),
  v('DEPLOY_TARGET','server',false,'guard','target'),
  v('PREVIEW_AUTH_USER','server',true,'guard','token'),
  v('PREVIEW_AUTH_PASSWORD','server',true,'guard','token'),
  v('NEXT_PUBLIC_SUPABASE_URL','public',false,'5.2','https-url'),
  v('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY','public',false,'5.2','token'),
  v('SUPABASE_SECRET_KEY','server',true,'5.2','token'),
  // Tooling only (pnpm db:types); the app never reads it. Not secret: it is part of the project URL.
  v('SUPABASE_PROJECT_REF','server',false,'optional','text'),
  v('R2_ACCOUNT_ID','server',false,'5.6','token'),
  v('R2_ENDPOINT','server',false,'5.6','https-url'),
  v('R2_ACCESS_KEY_ID','server',true,'5.6','token'),
  v('R2_SECRET_ACCESS_KEY','server',true,'5.6','token'),
  v('R2_BUCKET_IMAGES','server',false,'5.6','bucket'),
  v('R2_BUCKET_AUDIO','server',false,'5.8','bucket'),
  v('STRIPE_SECRET_KEY','server',true,'5.11','token'),
  v('STRIPE_WEBHOOK_SECRET','server',true,'5.12','token'),
  v('NEXT_PUBLIC_CAL_LINK','public',false,'5.13','text'),
  v('RATE_LIMIT_SALT','server',true,'5.1','token'),
  // Cache invalidation (D50) — signs the database trigger's POST to /api/revalidate. The same value is stored in Supabase
  // Vault as rts_revalidate_secret (migration 0013).
  v('REVALIDATE_SECRET','server',true,'5.8','token'),
  // D53 — Bearer token for POST /api/cron/images-sweep. Unset: the route answers 404 (no sweep runs).
  v('CRON_SECRET','server',true,'optional','token'),
  v('TRUSTED_PROXY_HOPS','server',false,'optional','hops'),
  v('ALERT_EMAIL_TO','server',false,'5.12','email'),
  // D48 — app email (alerts) goes through Hostinger Mail SMTP (lib/email). Until host, user, password and sender are
  // set, an alert is logged as "pending transport". Port defaults to 465 and SMTP_SECURE to true on 465 (implicit TLS).
  v('SMTP_HOST','server',false,'5.12','host'),
  v('SMTP_PORT','server',false,'optional','port'),
  v('SMTP_SECURE','server',false,'optional','bool'),
  v('SMTP_USER','server',false,'5.12','email'),
  v('SMTP_PASS','server',true,'5.12','password'),
  // The From address: SMTP_USER itself, or an alias of that mailbox set up in Hostinger (D41: never a made-up sender).
  v('EMAIL_FROM','server',false,'5.12','email'),
  v('NEXT_PUBLIC_ANALYTICS_ID','public',false,'optional','text'),
  // 5.9b (automatic transcripts) is post-launch and blocked by D4, but sits before 5.10 in SPRINTS: tagged '5.9b' these
  // would be required from 5.10 on while no code reads them. Optional until 5.9b is scheduled; tag them '5.9b' again then.
  v('TRANSCRIBE_API_KEY','server',true,'optional','token'),
  v('TRANSCRIBE_WEBHOOK_SECRET','server',true,'optional','token'),
  // The owner's admin guide (/guide/[token]). Optional so a missing one doesn't fail /api/health: the guide is then a 404.
  v('ADMIN_GUIDE_TOKEN','server',true,'optional','guide-token'),
  v('GUIDE_WHATSAPP_NUMBER','server',false,'optional','digits'),
  v('GUIDE_TESTING_MODE','server',false,'optional','bool'),
] as const satisfies readonly Spec[]
export type EnvName=typeof ENV[number]['name']
export type ServerEnv={readonly [K in EnvName]?:string}
export type EnvProblem={name:EnvName;problem:'missing'|'invalid'|'secret-in-public'}
type Options={mocks:boolean;target:string|undefined;sprint?:Sprint}

const at=(s:Sprint)=>SPRINTS.indexOf(s)
const isSprint=(r:Requirement):r is Sprint=>(SPRINTS as readonly string[]).includes(r)
/** True when this variable must be set now. */
export const isRequired=(spec:Spec,o:Options)=>!o.mocks&&isSprint(spec.required)&&at(spec.required)<=at(o.sprint??BACKEND_SPRINT)

const url=z.url({protocol:/^https?$/})
const BUCKET=/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/
const TOKEN=/^\S{8,4096}$/
/** A DNS host name (no scheme, port or path), e.g. smtp.hostinger.com. */
const HOST=/^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i
/** Secret key prefixes of the services in this contract. None may sit in a NEXT_PUBLIC_ variable. */
const SECRET_PREFIX=/^(sb_secret_|sk_live_|sk_test_|rk_live_|rk_test_|whsec_)/
function passes(rule:Rule,value:string,target:string|undefined):boolean{
  switch(rule){
    case 'target':return DEPLOY_TARGETS.includes(value)
    case 'flag':return true
    case 'otp-length':return /^(6|7|8|9|10)$/.test(value)
    case 'seconds':return /^\d{2,4}$/.test(value)&&Number(value)>=10&&Number(value)<=3600
    case 'url':return url.safeParse(value).success
    // http is accepted for a developer's own machine only.
    case 'https-url':return url.safeParse(value).success&&(value.startsWith('https://')||target==='local'&&/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/.test(value))
    case 'bucket':return BUCKET.test(value)
    case 'token':return TOKEN.test(value)
    case 'email':return z.email().max(254).safeParse(value).success
    case 'text':return value.length<=500&&!/\s/.test(value)
    case 'hops':return /^[0-5]$/.test(value)
    case 'host':return HOST.test(value)
    case 'port':return /^\d{1,5}$/.test(value)&&Number(value)>=1&&Number(value)<=65535
    case 'bool':return value==='true'||value==='false'
    // Any printable text up to 1024 characters, on one line.
    case 'password':return value.length<=1024&&!/[\r\n\0]/.test(value)
    // At least 32 characters, no spaces; it goes in a URL, so only URL-safe characters.
    case 'guide-token':return /^[A-Za-z0-9_~.-]{32,256}$/.test(value)
    // A phone number for wa.me: country code first, digits only (no +, spaces or dashes).
    case 'digits':return /^\d{7,15}$/.test(value)
  }
}
const valueOf=(env:Readonly<Record<string,string|undefined>>,name:string)=>env[name]?.trim()||undefined

/** Pure: checks one variable. Never returns or logs the value. */
function problemWith(spec:Spec,env:Readonly<Record<string,string|undefined>>,o:Options):EnvProblem['problem']|null{
  const value=valueOf(env,spec.name)
  if(!value)return isRequired(spec,o)?'missing':null
  if(!passes(spec.rule,value,o.target))return 'invalid'
  if(spec.scope==='public'&&(SECRET_PREFIX.test(value)||ENV.some(s=>s.secret&&valueOf(env,s.name)===value)))return 'secret-in-public'
  return null
}
/** Pure: every problem in `env`, by variable name only. */
export function checkEnv(env:Readonly<Record<string,string|undefined>>,o:Options):EnvProblem[]{
  return ENV.flatMap(spec=>{const problem=problemWith(spec,env,o);return problem?[{name:spec.name,problem}]:[]})
}

export class EnvError extends Error{
  constructor(readonly problems:readonly EnvProblem[]){super('Environment: '+problems.map(p=>`${p.name} ${p.problem}`).join(', ')+'. See .env.example.');this.name='EnvError'}
}
const running=():Options=>({mocks:mocksOn(),target:process.env.DEPLOY_TARGET})
/** Problems with the running environment (for /api/health). */
export const envProblems=()=>checkEnv(process.env,running())
/** One variable, checked on its own so a problem elsewhere doesn't stop unrelated work. Throws EnvError if it is
 *  required and missing, or set and invalid. */
export function env(name:EnvName):string|undefined{
  const spec=ENV.find(s=>s.name===name)
  if(!spec)throw new EnvError([{name,problem:'invalid'}])
  const problem=problemWith(spec,process.env,running())
  if(problem)throw new EnvError([{name,problem}])
  return valueOf(process.env,name)
}
/** Like `env`, for code that cannot run without the variable, whatever the sprint. */
export function requireEnv(name:EnvName):string{
  const value=env(name)
  if(!value)throw new EnvError([{name,problem:'missing'}])
  return value
}
