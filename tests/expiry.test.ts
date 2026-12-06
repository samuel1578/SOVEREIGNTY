import {beforeEach,describe,expect,it,vi} from 'vitest'
import {readFileSync} from 'node:fs'
// PLAN.md Sprint 5.5c §2 (D46) — each admin action expires exactly the public cache entries it touches
// (lib/services/expiry.ts). Every action must be in the map, so a new action without an expiry rule fails here.
const req=vi.hoisted(()=>({cookies:[] as {name:string;value:string}[],tags:[] as string[]}))
vi.mock('next/headers',()=>({cookies:async()=>({getAll:()=>req.cookies,set:()=>{}}),headers:async()=>new Headers()}))
vi.mock('next/cache',()=>({updateTag:(t:string)=>{req.tags.push(t)}}))
import * as admin from '@/app/actions/admin'
import * as svc from '@/lib/services/admin'
import {expiry,withExpiry} from '@/lib/services/expiry'
import {store} from '@/lib/services/store'
import type {Result} from '@/lib/types'

const pristine=structuredClone(store)
beforeEach(()=>{Object.assign(store,structuredClone(pristine));req.tags=[]})
async function owner<T>(fn:()=>Promise<Result<T>>){req.cookies=[{name:'rts-review',value:'owner'}];req.tags=[];const r=await fn();return {r,tags:[...req.tags].sort()}}

describe('every admin action has an expiry rule',()=>{
  const source=readFileSync('app/actions/admin.ts','utf8')
  const exported=[...source.matchAll(/^export async function (\w+)/gm)].map(m=>m[1])
  it('the map names exactly the actions and the services',()=>{
    expect(exported.length).toBeGreaterThan(20)
    expect(Object.keys(expiry).sort()).toEqual([...exported].sort())
    expect(Object.keys(svc).filter(k=>typeof (svc as Record<string,unknown>)[k]==='function').sort()).toEqual([...exported].sort())
  })
  it('each action runs through the map (no action expires tags of its own)',()=>{
    for(const name of exported)expect(source).toMatch(new RegExp(`export async function ${name}\\(\\.\\.\\.args:Parameters<typeof svc\\.${name}>\\)\\{return run\\('${name}',args\\)\\}`))
    expect(source.match(/updateTag\(/g)).toHaveLength(1)
  })
})

describe('the action → tag map (mock store, same tags as the live site)',()=>{
  it('a tier: its status and its price expire tier:<slug> and tiers',async()=>{
    expect((await owner(()=>admin.setTierStatus('tier-2','draft'))).tags).toEqual(['tier:tier-2','tiers'])
    expect((await owner(()=>admin.setTierPrice('tier-2',5900,{name:'New name'}))).tags).toEqual(['tier:tier-2','tiers'])
  })
  it('a module or a lesson expires its tier only',async()=>{
    const m=store.modules.find(x=>x.id==='m1')!
    expect((await owner(()=>admin.saveModule({id:'m1',tierId:'tier-1',title:'Renamed',description:m.description,sortOrder:m.sortOrder}))).tags).toEqual(['tier:tier-1','tiers'])
    const l=store.lessons.find(x=>x.id==='l2')!
    expect((await owner(()=>admin.saveLesson({id:'l2',tierId:'tier-1',moduleId:l.moduleId,title:'Renamed',summary:l.summary}))).tags).toEqual(['tier:tier-1','tiers'])
    expect((await owner(()=>admin.setStatus('m2','draft'))).tags).toEqual(['tier:tier-1','tiers'])
    expect((await owner(()=>admin.reorder('lessons','l1','l3'))).tags).toEqual(['tier:tier-1','tiers'])
  })
  it('a new lesson is found after its save',async()=>{
    const id=crypto.randomUUID()
    expect((await owner(()=>admin.saveLesson({id,tierId:'tier-1',moduleId:'m1',title:'New',summary:''}))).tags).toEqual(['tier:tier-1','tiers'])
  })
  it('a track expires audio and its category; a move expires both categories',async()=>{
    const a=store.audio.find(x=>x.id==='a2')!
    expect((await owner(()=>admin.saveAudio('a2',{title:'Renamed',description:a.description}))).tags).toEqual(['audio','category:category-2'])
    expect((await owner(()=>admin.saveAudio('a2',{title:'Moved',description:a.description,categoryId:'c1'}))).tags).toEqual(['audio','category:category-1','category:category-2'])
    expect((await owner(()=>admin.setStatus('a1','draft'))).tags).toEqual(['audio','category:category-1'])
    expect((await owner(()=>admin.removeAudio('a3'))).tags).toEqual(['audio','category:category-1'])
  })
  it('a category\'s new address expires the old and the new tag',async()=>{
    const c=store.categories.find(x=>x.id==='c2')!;c.status='draft'
    expect((await owner(()=>admin.saveCategory({id:'c2',title:c.title,slug:'renamed',description:c.description,sortOrder:c.sortOrder}))).tags).toEqual(['audio','category:category-2','category:renamed'])
  })
  it('approving a transcript expires the item\'s area',async()=>{
    const l=store.lessons.find(x=>x.id==='l2')!;l.transcriptDraftMd='Text';l.transcriptStatus='draft'
    expect((await owner(()=>admin.approveTranscript('l2','Text'))).tags).toEqual(['tier:tier-1','tiers'])
  })
  it('drafts, access, people and reads expire nothing; settings expire settings',async()=>{
    expect((await owner(()=>admin.saveTranscript('l2','Draft'))).tags).toEqual([])
    expect((await owner(()=>admin.getWorkspace())).tags).toEqual([])
    expect((await owner(()=>admin.saveSiteSettings({}))).tags).toEqual(['settings'])
  })
  it('a refused save expires nothing',async()=>{
    req.cookies=[{name:'rts-review',value:'member'}];req.tags=[]
    expect((await admin.setTierStatus('tier-1','draft')).ok).toBe(false)
    expect(req.tags).toEqual([])
  })
})

describe('withExpiry fallbacks',()=>{
  it('a successful save whose row can\'t be found expires catalog',async()=>{
    const {tags}=await withExpiry(expiry.saveAudio,['no-such-id',{}],async()=>({ok:true}))
    expect(tags).toEqual(['catalog'])
  })
  it('unvalidated input names nothing and is left to the service',async()=>{
    const {tags}=await withExpiry(expiry.saveModule,[null],async()=>({ok:true}))
    expect(tags).toEqual(['catalog'])
  })
})
