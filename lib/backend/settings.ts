import 'server-only'
import {userClient} from '../supabase/server'
import {check,list} from './errors'
import type {Cols} from './rows'
import type {Json} from '../database.types'
import type {CoachingSettings} from '../types'

// PLAN.md Sprint 5.5a (R-04, D37) — site settings and coaching settings with mocks off. Saves go through
// public.merge_site_setting (0008): the keys sent replace those keys only, so a save never erases the others. RLS lets
// the owner write any setting and an assistant 'coaching' only.

/** The admin's field names (lib/schemas/admin.ts) → where each lives in public.site_settings. */
export const SETTING_FIELDS={
  'Contact email':['contact','email'],
  'Social links':['social','links'],
  'Default SEO title':['seo_defaults','title'],
  'Default SEO description':['seo_defaults','description'],
} as const satisfies Record<string,readonly ['contact'|'social'|'seo_defaults',string]>
type Field=keyof typeof SETTING_FIELDS

type SettingRow=Cols<'site_settings','key'|'value'>
/** A stored setting: the jsonb object, or an empty one when the value is not an object. */
const object=(v:Json|undefined):Record<string,Json|undefined>=>v&&typeof v==='object'&&!Array.isArray(v)?v:{}
async function rows(keys:string[]):Promise<SettingRow[]>{
  const c=await userClient()
  return list<SettingRow>(await c.from('site_settings').select('key,value').in('key',keys))
}

/** The site settings as the admin form shows them. */
export async function loadSiteSettings():Promise<Record<string,string>>{
  const byKey=new Map((await rows(['contact','social','seo_defaults'])).map(r=>[r.key,object(r.value)]))
  const out:Record<string,string>={}
  for(const [field,[key,prop]] of Object.entries(SETTING_FIELDS)){
    const v=byKey.get(key)?.[prop]
    if(typeof v==='string')out[field]=v
  }
  return out
}

/** R-04 — only the fields sent change; one merge per setting. */
export async function saveSiteSettings(input:Partial<Record<Field,string>>){
  const patches=new Map<string,Record<string,string>>()
  for(const [field,value] of Object.entries(input) as [Field,string|undefined][]){
    if(value===undefined)continue
    const [key,prop]=SETTING_FIELDS[field]
    patches.set(key,{...patches.get(key),[prop]:value})
  }
  const c=await userClient()
  for(const [setting,patch] of patches)check(await c.rpc('merge_site_setting',{setting,patch}))
}

const COACHING_KEYS=['calLink','introMd','sessionLength','pricePence','location','cancellationPolicy'] as const
/** Stored coaching settings over `defaults`; a stored value of the wrong type is ignored. */
export async function loadCoaching(defaults:CoachingSettings):Promise<CoachingSettings>{
  const value=object((await rows(['coaching']))[0]?.value)
  const out={...defaults}
  for(const k of COACHING_KEYS){
    const v=value[k]
    if(k==='pricePence'){if(v===null||(typeof v==='number'&&Number.isSafeInteger(v)&&v>=0))out.pricePence=v as number|null}
    else if(typeof v==='string')out[k]=v
  }
  return out
}

/** Only the keys given are written (an assistant's save carries no price, and the owner's price stays). */
export async function saveCoaching(patch:Partial<CoachingSettings>){
  const c=await userClient()
  const clean=Object.fromEntries(Object.entries(patch).filter(([,v])=>v!==undefined))
  check(await c.rpc('merge_site_setting',{setting:'coaching',patch:clean}))
}
