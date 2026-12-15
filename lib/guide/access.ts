import 'server-only'
import {createHash,timingSafeEqual} from 'node:crypto'

// The owner's admin guide (/guide/[token]). The token is a long random string in ADMIN_GUIDE_TOKEN (at least 32
// characters). Unset, too short or wrong → the page answers 404. Both sides are hashed first so the comparison takes
// the same time whatever the lengths.
export const GUIDE_TOKEN_MIN=32
const digest=(s:string)=>createHash('sha256').update(s,'utf8').digest()

export function guideAllowed(token:string|undefined,env:Readonly<Record<string,string|undefined>>=process.env):boolean{
  const want=env.ADMIN_GUIDE_TOKEN?.trim()
  if(!want||want.length<GUIDE_TOKEN_MIN||typeof token!=='string')return false
  let given=token
  try{given=decodeURIComponent(token)}catch{/* keep it as it came */}
  return timingSafeEqual(digest(given),digest(want))
}

/** The WhatsApp number, digits only (country code first, no +). Anything else → none, and only "Copy" is offered. */
export function guideWhatsApp(env:Readonly<Record<string,string|undefined>>=process.env):string|undefined{
  const n=env.GUIDE_WHATSAPP_NUMBER?.trim()
  return n&&/^\d{7,15}$/.test(n)?n:undefined
}
export const guideTesting=(env:Readonly<Record<string,string|undefined>>=process.env)=>env.GUIDE_TESTING_MODE?.trim()==='true'
