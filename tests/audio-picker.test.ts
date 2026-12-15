import {beforeEach,describe,expect,it,vi} from 'vitest'
// D54 — the audio library with mocks on: the picker's keyset paging and search, attaching a library file, the
// transcript-copy rule, the course flags, and the cache tags of the new actions.
const req=vi.hoisted(()=>({cookies:[] as {name:string;value:string}[],tags:[] as string[]}))
vi.mock('next/headers',()=>({cookies:async()=>({getAll:()=>req.cookies,set:()=>{}}),headers:async()=>new Headers()}))
vi.mock('next/cache',()=>({updateTag:(t:string)=>{req.tags.push(t)}}))
import * as actions from '@/app/actions/admin'
import * as admin from '@/lib/services/admin'
import {store} from '@/lib/services/store'
import {as} from './helpers'
import {AUDIO_PAGE,BAD_FILE_CURSOR,decodeFileCursor,encodeFileCursor,fileSize,lessonLine,moduleFlags,needsAttention,usedIn,type CourseLesson} from '@/lib/course-admin'
import type {AudioFile,AudioFilePage,Result} from '@/lib/types'

const pristine=structuredClone(store)
beforeEach(()=>{Object.assign(store,structuredClone(pristine));req.tags=[]})
const ok=<T,>(r:Result<T>)=>{if(!r.ok)throw new Error(r.error);return r.data}
const file=(i:number):AudioFile=>({id:`file-x${String(i).padStart(2,'0')}`,name:`Extra ${i}.mp3`,mime:'audio/mpeg',bytes:1000,durationSeconds:30+i,uploadedBy:null,createdAt:`2026-12-${String(1+i).padStart(2,'0')}T09:00:00.000Z`,usedIn:[]})
const page=(q:{search?:string;cursor?:string}={})=>as('assistant',()=>admin.listAudioFiles(q))

describe('the picker pages by keyset, newest first',()=>{
  it('a page is AUDIO_PAGE files; Load more continues after the cursor with no gaps or repeats, then stops',async()=>{
    store.audioFiles.push(...Array.from({length:25},(_,i)=>file(i)))
    const total=store.audioFiles.length,seen:string[]=[]
    let p:AudioFilePage=ok(await page()),pages=1
    expect(p.files).toHaveLength(AUDIO_PAGE)
    seen.push(...p.files.map(f=>f.id))
    while(p.next){p=ok(await page({cursor:p.next}));pages++;seen.push(...p.files.map(f=>f.id))}
    expect(pages).toBe(Math.ceil(total/AUDIO_PAGE))
    expect(new Set(seen).size).toBe(total)
    expect(seen.length).toBe(total)
    // Newest first: the extras were made last, in December.
    expect(seen[0]).toBe('file-x24')
  })
  it('a full last page says there is nothing more',async()=>{
    store.audioFiles=Array.from({length:AUDIO_PAGE},(_,i)=>file(i))
    expect(ok(await page()).next).toBeNull()
  })
  it('search matches the file name or the title of an item using it, as plain text',async()=>{
    store.audioFiles.push(file(1),{...file(2),name:'Breath 100%.mp3'})
    expect(ok(await page({search:'extra 1'})).files.map(f=>f.name)).toEqual(['Extra 1.mp3'])
    expect(ok(await page({search:'100%'})).files.map(f=>f.name)).toEqual(['Breath 100%.mp3'])
    // The trial lesson's title is "[Lesson title]"; its file is named "[Lesson file 1].mp3".
    expect(ok(await page({search:'[lesson title]'})).files.map(f=>f.id)).toEqual(['file-l1'])
    expect(ok(await page({search:'nothing like this'})).files).toEqual([])
  })
  it('each file says where it is used',async()=>{
    const f=ok(await page({search:'[lesson file 1]'})).files[0]
    expect(f.usedIn).toEqual([{kind:'lesson',id:'l1',title:'[Lesson title]',status:'published',tierId:'tier-1',moduleId:'m1'}])
    expect(usedIn(f)).toBe('Used in [Lesson title]')
  })
  it('a cursor it didn’t write is refused; members and visitors are refused',async()=>{
    expect(await page({cursor:'garbage'})).toEqual({ok:false,error:BAD_FILE_CURSOR})
    expect((await as('member',()=>admin.listAudioFiles({}))).ok).toBe(false)
    expect((await as('visitor',()=>admin.listAudioFiles({}))).ok).toBe(false)
  })
  it('the cursor round-trips and rejects anything else',()=>{
    const c=encodeFileCursor({createdAt:'2026-12-01T09:00:00.000Z',id:'00000000-0000-4000-c000-000000000001'})
    expect(decodeFileCursor(c)).toEqual({at:'2026-12-01T09:00:00.000Z',id:'00000000-0000-4000-c000-000000000001'})
    for(const bad of ['','|x','nope|abc','2026-12-01T09:00:00Z|','2026-12-01T09:00:00Z|a b'])expect(decodeFileCursor(bad)).toBeNull()
  })
})

describe('attaching a library file (mock store)',()=>{
  const lesson=(id:string)=>store.lessons.find(l=>l.id===id)!
  it('an assistant attaches another lesson’s file to a draft; the approved text comes as a draft',async()=>{
    const l2=lesson('l2')
    expect(ok(await as('assistant',()=>admin.saveLesson({id:'l2',tierId:'tier-1',moduleId:'m1',title:l2.title,summary:l2.summary,audioFileId:'file-l1'})))).toBeUndefined()
    expect(lesson('l2')).toMatchObject({audioFileId:'file-l1',durationSeconds:60,transcriptStatus:'draft',transcriptDraftMd:'[Transcript]'})
    expect(lesson('l2').transcriptMd).toBeUndefined()
    // Both lessons now use one file.
    expect(ok(await page({search:'[lesson file 1]'})).files[0].usedIn.map(u=>u.id).sort()).toEqual(['l1','l2'])
  })
  it('an assistant cannot change the file of a live lesson; the owner can',async()=>{
    const l1=lesson('l1'),input={id:'l1',tierId:'tier-1',moduleId:'m1',title:l1.title,summary:l1.summary,audioFileId:'file-a1'}
    expect(await as('assistant',()=>admin.saveLesson(input))).toMatchObject({ok:false,error:'forbidden'})
    expect(lesson('l1').audioFileId).toBe('file-l1')
    expect((await as('owner',()=>admin.saveLesson(input))).ok).toBe(true)
    expect(lesson('l1')).toMatchObject({audioFileId:'file-a1',durationSeconds:60,transcriptReplaced:true})
  })
  it('a file that isn’t in the library is refused',async()=>{
    const r=await as('assistant',()=>admin.saveLesson({id:'l2',tierId:'tier-1',moduleId:'m1',title:'x',summary:'',audioFileId:'file-nope'}))
    expect(r).toEqual({ok:false,error:'Choose an audio file from the list.'})
  })
  it('free audio takes a library file the same way',async()=>{
    expect((await as('assistant',()=>admin.saveAudio('a2',{audioFileId:'file-l1'}))).ok).toBe(true)
    expect(store.audio.find(a=>a.id==='a2')).toMatchObject({audioFileId:'file-l1',durationSeconds:60})
  })
})

describe('free audio follows the lesson rules (mock store)',()=>{
  const track=(id:string)=>store.audio.find(a=>a.id===id)!
  it('an assistant attaches a file to a draft track; another item’s approved text comes in as a draft',async()=>{
    delete track('a5').transcriptDraftMd
    expect((await as('assistant',()=>admin.saveAudio('a5',{audioFileId:'file-l1'}))).ok).toBe(true)
    expect(track('a5')).toMatchObject({audioFileId:'file-l1',durationSeconds:60,transcriptStatus:'draft',transcriptDraftMd:'[Transcript]'})
  })
  it('a track with its own draft keeps it',async()=>{
    track('a5').transcriptDraftMd='My own words'
    expect((await as('assistant',()=>admin.saveAudio('a5',{audioFileId:'file-l1'}))).ok).toBe(true)
    expect(track('a5').transcriptDraftMd).toBe('My own words')
  })
  it('an assistant cannot change the file of live audio; the owner can',async()=>{
    expect(track('a1').status).toBe('published')
    expect(await as('assistant',()=>admin.saveAudio('a1',{audioFileId:'file-a2'}))).toMatchObject({ok:false,error:'forbidden'})
    expect(await as('assistant',()=>admin.saveAudio('a1',{audioFileId:null}))).toMatchObject({ok:false,error:'forbidden'})
    expect(track('a1').audioFileId).toBe('file-a1')
    expect((await as('owner',()=>admin.saveAudio('a1',{audioFileId:'file-a2'}))).ok).toBe(true)
    expect(track('a1').audioFileId).toBe('file-a2')
  })
  it('a made-up file, or a file and an upload together, are refused; null takes the file off',async()=>{
    expect(await as('assistant',()=>admin.saveAudio('a2',{audioFileId:'file-nope'}))).toEqual({ok:false,error:'Choose an audio file from the list.'})
    expect(await as('assistant',()=>admin.saveAudio('a2',{audioFileId:'file-l1',uploadKey:'00000000-0000-4000-8000-0000000000d1'})))
      .toEqual({ok:false,error:'Choose one audio file: upload a new one or pick one from the list.'})
    expect((await as('assistant',()=>admin.saveAudio('a2',{audioFileId:null}))).ok).toBe(true)
    expect(track('a2')).toMatchObject({durationSeconds:0});expect(track('a2').audioFileId).toBeUndefined()
  })
  it('a new upload becomes a library file the track uses',async()=>{
    const key='00000000-0000-4000-8000-0000000000d2'
    expect(await as('assistant',()=>admin.saveAudio('a3',{uploadKey:key,durationSeconds:95}))).toEqual({ok:true,data:undefined})
    expect(track('a3')).toMatchObject({audioFileId:key,durationSeconds:95})
    expect(ok(await page({search:'[Audio title 3]'})).files.map(f=>f.id)).toContain(key)
  })
  it('getAudioFile returns the track’s file, or null when there is none',async()=>{
    expect(ok(await as('assistant',()=>admin.getAudioFile('file-a1')))).toMatchObject({id:'file-a1',usedIn:[]})
    expect(ok(await as('assistant',()=>admin.getAudioFile('file-nope')))).toBeNull()
    expect((await as('member',()=>admin.getAudioFile('file-a1'))).ok).toBe(false)
  })
})

describe('deleting an unused file (mock store)',()=>{
  beforeEach(()=>{store.audioFiles.push(file(1))})
  it('the owner deletes a file nothing uses; it leaves the picker',async()=>{
    expect((await as('owner',()=>admin.deleteAudioFile('file-x01'))).ok).toBe(true)
    expect(store.audioFiles.some(f=>f.id==='file-x01')).toBe(false)
    expect(ok(await page({search:'Extra 1'})).files).toEqual([])
  })
  it('a file in use is refused with a plain sentence, and stays',async()=>{
    expect(await as('owner',()=>admin.deleteAudioFile('file-a1'))).toEqual({ok:false,error:'This file is still used by a lesson or a free audio. Remove it from them first.'})
    expect(store.audioFiles.some(f=>f.id==='file-a1')).toBe(true)
  })
  it('an assistant is refused, even for an unused file',async()=>{
    expect((await as('assistant',()=>admin.deleteAudioFile('file-x01'))).ok).toBe(false)
    expect(store.audioFiles.some(f=>f.id==='file-x01')).toBe(true)
  })
  it('a file already gone says so',async()=>{
    expect(await as('owner',()=>admin.deleteAudioFile('file-gone'))).toEqual({ok:false,error:'This audio file no longer exists.'})
  })
})

describe('what the course screens show',()=>{
  const l=(o:Partial<CourseLesson>):CourseLesson=>({id:'x',tierId:'t',moduleId:'m',title:'Lesson',status:'published',durationSeconds:600,transcriptStatus:'approved',audioFileId:'f',sortOrder:0,isPreview:false,...o})
  it('module flags: most urgent first, "Ready" only when nothing else applies',()=>{
    expect(moduleFlags({status:'published'},[l({})])).toEqual([{kind:'ready',text:'Ready'}])
    expect(moduleFlags({status:'published'},[l({audioFileId:undefined})]).map(f=>f.text)).toEqual(['1 lesson needs audio'])
    expect(moduleFlags({status:'draft'},[l({audioFileId:undefined}),l({audioFileId:undefined,status:'draft'}),l({transcriptStatus:'draft'})]).map(f=>f.text))
      .toEqual(['2 lessons need audio','1 transcript to approve','Draft change'])
    expect(moduleFlags({status:'published'},[])).toEqual([{kind:'empty',text:'No lessons yet'}])
  })
  it('needs attention counts lessons that can’t be published yet',()=>{
    expect(needsAttention([l({}),l({audioFileId:undefined}),l({transcriptStatus:'none'}),l({title:' '})])).toBe(3)
  })
  it('a lesson’s line says its audio, then its transcript',()=>{
    expect(lessonLine(l({durationSeconds:720}))).toBe('Audio · 12 min · Transcript approved')
    expect(lessonLine(l({audioFileId:undefined,transcriptStatus:'none'}))).toBe('Needs audio · No transcript yet')
  })
  it('file sizes and "used in"',()=>{
    expect(fileSize(2_500_000)).toBe('2.5 MB')
    expect(fileSize(400)).toBe('1 KB')
    expect(usedIn({usedIn:[]})).toBe('Not used yet')
    expect(usedIn({usedIn:[{kind:'lesson',id:'a',title:'One',status:'draft'},{kind:'audio',id:'b',title:'Two',status:'draft'},{kind:'audio',id:'c',title:'Three',status:'draft'}]})).toBe('Used in One and 2 others')
  })
})

describe('cache tags (D46) for the new actions',()=>{
  const owner=async<T,>(fn:()=>Promise<Result<T>>)=>{req.cookies=[{name:'rts-review',value:'owner'}];req.tags=[];await fn();return [...req.tags].sort()}
  it('the reads and the picker expire nothing',async()=>{
    expect(await owner(()=>actions.getCourses())).toEqual([])
    expect(await owner(()=>actions.getCourseTier('tier-1'))).toEqual([])
    expect(await owner(()=>actions.getCourseModule('m1'))).toEqual([])
    expect(await owner(()=>actions.listAudioFiles({}))).toEqual([])
    expect(await owner(()=>actions.getAudioFile('file-a1'))).toEqual([])
  })
  it('deleting an unused file expires nothing: no page shows it',async()=>{
    store.audioFiles.push(file(2))
    expect(await owner(()=>actions.deleteAudioFile('file-x02'))).toEqual([])
    expect(store.audioFiles.some(f=>f.id==='file-x02')).toBe(false)
  })
  it('attaching a file to a lesson expires its tier, as any lesson save does',async()=>{
    const l2=store.lessons.find(l=>l.id==='l2')!
    expect(await owner(()=>actions.saveLesson({id:'l2',tierId:'tier-1',moduleId:'m1',title:l2.title,summary:l2.summary,audioFileId:'file-l1'}))).toEqual(['tier:tier-1','tiers'])
  })
})
