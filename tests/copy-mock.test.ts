import {beforeAll,afterAll,describe,expect,it,vi} from 'vitest'
// PLAN.md Sprint 5.5b (D39) — with mocks on (review, tests) the in-memory store plays public.site_copy: an assistant's
// draft never reaches the public read, the owner's publish does, a stale save is a conflict, and discarding restores
// what is published. The same rules as migration 0006 and its pgTAP file.
const req=vi.hoisted(()=>({cookies:[] as {name:string;value:string}[],tags:[] as string[]}))
vi.mock('next/headers',()=>({cookies:async()=>({getAll:()=>req.cookies,set:()=>{}}),headers:async()=>new Headers()}))
vi.mock('next/cache',()=>({updateTag:(t:string)=>{req.tags.push(t)}}))
import * as copy from '@/app/actions/copy'
import {publishedCopy} from '@/lib/services/copy'
import {store} from '@/lib/services/store'
import {defaultCopy,defaultPageCopy,textOf} from '@/lib/copy'
import type {Identity} from '@/lib/types'

beforeAll(()=>{vi.spyOn(globalThis,'setTimeout').mockImplementation(((fn:()=>void)=>{queueMicrotask(fn);return 0}) as unknown as typeof setTimeout)})
afterAll(()=>{vi.restoreAllMocks()})
const as=(id:Identity)=>{req.cookies=[{name:'rts-review',value:id}]}
const page=async()=>textOf({...defaultPageCopy('home'),...await publishedCopy('home')})

describe('draft, publish, discard (mocks on)',()=>{
  it('an empty store renders the code defaults',async()=>{
    expect(Object.keys(store.copy)).toEqual([])
    expect((await page())('home.welcome')).toBe(defaultCopy('home.welcome'))
  })
  it('an assistant\'s draft is not public, and a save over an old version is a conflict',async()=>{
    as('assistant')
    const first=await copy.saveCopyDraft('home.closing','A new closing line.')
    expect(first.ok).toBe(true)
    expect((await page())('home.closing')).toBe(defaultCopy('home.closing'))
    const stale=await copy.saveCopyDraft('home.closing','Someone else, from an old screen.')
    expect(stale.ok).toBe(false)
    if(!stale.ok)expect(stale.code).toBe('conflict')
    expect(store.copy['home.closing'].draft).toBe('A new closing line.')
    if(!first.ok)return
    const second=await copy.saveCopyDraft('home.closing','A better closing line.',first.data)
    expect(second.ok).toBe(true)
    expect((await copy.publishPage('home')).ok).toBe(false)
    expect(req.tags).toEqual([])
  })
  it('the owner\'s publish goes live, writes a revision and expires only that page\'s tag',async()=>{
    as('owner')
    const r=await copy.publishPage('home')
    expect(r).toEqual({ok:true,data:['home.closing']})
    expect((await page())('home.closing')).toBe('A better closing line.')
    expect(store.copyRevisions.map(x=>[x.key,x.value])).toEqual([['home.closing','A better closing line.']])
    expect(req.tags).toEqual(['copy:home','slots:home']) // publish_page publishes the page's text and images (0014)
    req.tags=[]
    expect(await copy.publishPage('home')).toEqual({ok:true,data:[]})
    expect(req.tags).toEqual([])
  })
  it('discarding puts the draft back to what is published',async()=>{
    as('assistant')
    const drafts=await copy.getDraftCopy('home')
    if(!drafts.ok)throw new Error(drafts.error)
    const row=drafts.data.find(d=>d.key==='home.closing')!
    expect(row).toMatchObject({draft:'A better closing line.',published:'A better closing line.',changed:false})
    expect((await copy.saveCopyDraft('home.closing','Not this.',row.version)).ok).toBe(true)
    expect(await copy.discardPage('home')).toEqual({ok:true,data:['home.closing']})
    expect(store.copy['home.closing'].draft).toBe('A better closing line.')
  })
})
