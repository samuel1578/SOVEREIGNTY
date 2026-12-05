import 'server-only'
import {createHmac,randomBytes} from 'node:crypto'
import {env} from './env'
import {mocksOn} from './runtime-target'

// PLAN.md Sprint 5.4, D40 — new-device sign-in alerts for staff. A device is a salted HMAC of a coarse browser and
// operating system plus the network the request came from (IPv4 /24, IPv6 /48). Nothing readable is stored: not the
// user agent, not the address. Coarse on purpose: a browser update or a new address inside the same network is the
// same device; a new browser, a new computer or a different network is a new one.

const g=globalThis as unknown as {__rtsDeviceSalt?:string}
/** Same secret as the rate limits, under its own label, so the two hashes can't be matched. */
function salt():string|null{
  let s:string|undefined
  try{s=env('RATE_LIMIT_SALT')}catch{s=undefined}
  if(s)return s
  return mocksOn()?g.__rtsDeviceSalt??=randomBytes(32).toString('hex'):null
}

const BROWSERS:[RegExp,string][]=[[/Edg\//,'Edge'],[/OPR\/|Opera/,'Opera'],[/SamsungBrowser/,'Samsung'],[/Firefox\/|FxiOS/,'Firefox'],[/Chrome\/|CriOS/,'Chrome'],[/Safari\//,'Safari']]
const SYSTEMS:[RegExp,string][]=[[/iPhone|iPad|iPod/,'iOS'],[/Android/,'Android'],[/Windows/,'Windows'],[/Mac OS X|Macintosh/,'macOS'],[/CrOS/,'ChromeOS'],[/Linux/,'Linux']]
const first=(ua:string,list:[RegExp,string][])=>list.find(([re])=>re.test(ua))?.[1]??'other'
/** Browser family and operating system only, never versions. */
export const coarseAgent=(ua:string|null|undefined)=>{const s=(ua??'').slice(0,512);return `${first(s,BROWSERS)}|${first(s,SYSTEMS)}`}

/** The network part of an address: IPv4 /24, IPv6 /48. Anything unparseable is 'unknown'. */
export function networkOf(address:string|null|undefined):string{
  const a=(address??'').trim().replace(/^::ffff:/i,'')
  const v4=a.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.\d{1,3}$/)
  if(v4&&v4.slice(1,4).every(n=>Number(n)<=255))return `${v4[1]}.${v4[2]}.${v4[3]}.0/24`
  if(a.includes(':')&&/^[0-9a-f:]+$/i.test(a)){
    const [head='',tail='']=a.toLowerCase().split('::'),h=head?head.split(':'):[],t=tail?tail.split(':'):[]
    const groups=a.includes('::')?[...h,...Array(Math.max(0,8-h.length-t.length)).fill('0'),...t]:h
    if(groups.length===8&&groups.every(x=>/^[0-9a-f]{1,4}$/.test(x)))return groups.slice(0,3).map(x=>x.replace(/^0+(?=.)/,'')).join(':')+'::/48'
  }
  return 'unknown'
}

/** 64 hex characters, or null when there is no salt to hash with (mocks off without RATE_LIMIT_SALT). */
export function deviceFingerprint(userAgent:string|null|undefined,address:string|null|undefined):string|null{
  const s=salt()
  if(!s)return null
  return createHmac('sha256',s).update(['staff-device',coarseAgent(userAgent),networkOf(address)].join('\u0000')).digest('hex')
}
