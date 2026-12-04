import 'server-only'
// PLAN.md Sprint 5.1 (logging) — server logs must not carry personal data: no emails, names, tokens, message text,
// query parameters or signed URLs. An unexpected error is logged as its class, code and a scrubbed message, plus
// stack frames without the message line. The reference id shown to the person is the key to find it.

const MAX_MESSAGE=300
const MAX_FRAMES=8
/** Order matters: URLs first (their query strings hold signatures), then bearer tokens, JWTs, emails and long tokens. */
const RULES:readonly [RegExp,(m:string,...g:string[])=>string][]=[
  [/\b(?:https?|wss?):\/\/[^\s"'<>)]+/gi,m=>{try{const u=new URL(m);return u.origin+u.pathname.replace(/[^/]{24,}/g,'[token]')+(u.search||u.hash?'?[redacted]':'')}catch{return '[url]'}}],
  [/\b(Bearer|Basic)\s+\S+/gi,(_,scheme)=>`${scheme} [redacted]`],
  [/\beyJ[A-Za-z0-9_-]*\.[A-Za-z0-9_-]*\.?[A-Za-z0-9_-]*/g,()=>'[token]'],
  [/[^\s@"'<>(),;:]+@[^\s@"'<>(),;:]+\.[^\s@"'<>(),;:]+/g,()=>'[email]'],
  [/\b(?:sb_secret_|sb_publishable_|sk_live_|sk_test_|rk_live_|rk_test_|whsec_)\S*/g,()=>'[token]'],
  // Long runs with a digit: hex, base64url, API keys. Long snake_case names (no digit) stay readable.
  [/(?=[A-Za-z0-9_-]*\d)[A-Za-z0-9_-]{24,}/g,()=>'[token]'],
  [/(?=[A-Za-z0-9+/]*\d)(?=[A-Za-z0-9+/]*[+/])[A-Za-z0-9+/]{24,}={0,2}/g,()=>'[token]'],
  // Postgres details such as `Key (email)=(someone@example.com)` carry the row's values.
  [/=\([^)]*\)/g,()=>'=([value])'],
  // Quoted text may be what a person typed. Database identifiers (snake_case, e.g. constraint names) are kept.
  [/(["'`])((?:(?!\1).){0,500})\1/g,(m,q,inner)=>/^[a-z0-9]+(?:_[a-z0-9]+)+$/.test(inner)?m:`${q}[value]${q}`],
]
/** Removes personal data and secrets from a log string. */
export function scrub(text:string):string{
  let out=text
  for(const [re,fn] of RULES)out=out.replace(re,fn)
  return out
}
export type LoggedError={name:string;code?:string;message?:string;frames?:string[]}
/** What the log keeps of a thrown value. Never the raw message, never `cause`, never extra properties. */
export function describeError(e:unknown):LoggedError{
  if(!(e instanceof Error))return {name:typeof e}
  const raw=(e as {code?:unknown}).code
  const code=typeof raw==='string'||typeof raw==='number'?scrub(String(raw)).slice(0,40):undefined
  // Frames are source locations (function, file, line), never data; the message line above them is dropped.
  const frames=(e.stack??'').split('\n').filter(l=>/^\s+at /.test(l)).slice(0,MAX_FRAMES).map(l=>l.trim())
  return {name:e.name,...(code&&{code}),message:scrub(e.message).slice(0,MAX_MESSAGE),...(frames.length&&{frames})}
}
/** Logs an unexpected error under the reference shown to the person. */
export function logError(ref:string,e:unknown){console.error(`[rts ${ref}]`,describeError(e))}
