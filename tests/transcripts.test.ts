import {describe,expect,it} from 'vitest'
import {as} from './helpers'
import * as admin from '@/lib/services/admin'
import {store} from '@/lib/services/store'
import {TRANSCRIPT_ERRORS,decodeTranscript,transcriptFileProblem,transcriptTextProblem} from '@/lib/transcript'

const lesson=(id:string)=>store.lessons.find(l=>l.id===id)!
const audio=(id:string)=>store.audio.find(a=>a.id===id)!

function file(bytes:number[]|string,name='transcript.txt'){
  return new File([typeof bytes==='string'?bytes:new Uint8Array(bytes)],name,{type:'text/plain'})
}
function upload(f:File){const form=new FormData();form.set('file',f);return form}

describe('Sprint 5.9a - transcript text is checked before it is stored',()=>{
  it('accepts UTF-8 text and refuses invalid bytes',()=>{
    expect(decodeTranscript(new TextEncoder().encode('Hello, sovereignty.'))).toEqual({text:'Hello, sovereignty.'})
    expect(decodeTranscript(new Uint8Array([0xff,0xfe,0x00]))).toEqual({error:TRANSCRIPT_ERRORS.bytes})
    expect(decodeTranscript(new Uint8Array())).toEqual({error:TRANSCRIPT_ERRORS.empty})
  })
  it('refuses a lone surrogate and a NUL character',()=>{
    expect(transcriptTextProblem('\ud800')).toBe(TRANSCRIPT_ERRORS.text)
    expect(transcriptTextProblem('a\u0000b')).toBe(TRANSCRIPT_ERRORS.text)
    expect(transcriptTextProblem('plain text')).toBeNull()
  })
  it('allows only .txt and .md files within the 1 MB cap',()=>{
    expect(transcriptFileProblem({name:'a.txt',size:10})).toBeNull()
    expect(transcriptFileProblem({name:'a.MD',size:10})).toBeNull()
    expect(transcriptFileProblem({name:'a.docx',size:10})).toBe(TRANSCRIPT_ERRORS.type)
    expect(transcriptFileProblem({name:'a.txt',size:0})).toBe(TRANSCRIPT_ERRORS.empty)
    expect(transcriptFileProblem({name:'a.txt',size:1_000_001})).toBe(TRANSCRIPT_ERRORS.size)
  })
  it('reads a valid upload on the server, and refuses the wrong file or invalid UTF-8',async()=>{
    const ok=await as('assistant',()=>admin.readTranscriptFile(upload(file('A transcript'))))
    expect(ok).toEqual({ok:true,data:'A transcript'})
    expect(await as('assistant',()=>admin.readTranscriptFile(upload(file('x','a.docx'))))).toMatchObject({ok:false,error:TRANSCRIPT_ERRORS.type})
    expect(await as('assistant',()=>admin.readTranscriptFile(upload(file([0xff,0xfe]))))).toMatchObject({ok:false,error:TRANSCRIPT_ERRORS.bytes})
    expect(await as('member',()=>admin.readTranscriptFile(upload(file('x'))))).toMatchObject({ok:false})
  })
  it('refuses bad pasted text, and gives a plain message when approving an empty box',async()=>{
    expect(await as('owner',()=>admin.saveTranscript('l2','\ud800'))).toMatchObject({ok:false,error:TRANSCRIPT_ERRORS.text})
    expect(await as('owner',()=>admin.approveTranscript('l2','   '))).toEqual({ok:false,error:'Add the transcript text before approving.'})
  })
})

describe('Sprint 5.9a - no lesson is stuck at "No transcript yet"',()=>{
  it('a lesson with no transcript can get a draft and be approved',async()=>{
    const l=lesson('l2');l.status='draft';l.transcriptStatus='none';delete l.transcriptMd;delete l.transcriptDraftMd
    expect((await as('assistant',()=>admin.saveTranscript('l2','Pasted words'))).ok).toBe(true)
    expect(l).toMatchObject({transcriptDraftMd:'Pasted words',transcriptStatus:'draft'})
    expect((await as('assistant',()=>admin.approveTranscript('l2','Pasted words'))).ok).toBe(true)
    expect(l).toMatchObject({transcriptMd:'Pasted words',transcriptStatus:'approved'})
    expect(l.transcriptDraftMd).toBeUndefined()
  })
  it('an upload leaves the transcript at "No transcript yet", never Processing',async()=>{
    const id=crypto.randomUUID()
    expect((await as('assistant',()=>admin.confirmUpload(id,{title:'New audio',categoryId:'c1',durationSeconds:60}))).ok).toBe(true)
    expect(audio(id).transcriptStatus).toBe('none')
    const l=lesson('l2');l.status='draft';l.transcriptMd='OLD';l.transcriptDraftMd='OLD DRAFT';l.transcriptStatus='approved';delete l.version
    expect((await as('assistant',()=>admin.saveLesson({id:'l2',tierId:l.tierId,moduleId:l.moduleId,title:l.title,summary:l.summary,uploadKey:crypto.randomUUID(),durationSeconds:70}))).ok).toBe(true)
    // D24 (kept by D47): the old approved text stays public; it is no longer approved for the new file, and the
    // pending draft is kept for the reviewer, so the status describes that draft.
    expect(l.transcriptStatus).toBe('draft')
    expect(l).toMatchObject({transcriptMd:'OLD',transcriptDraftMd:'OLD DRAFT',transcriptReplaced:true})
  })
  it('D47: after a replaced file, discarding the draft never re-approves the old text',async()=>{
    const l=lesson('l2');l.status='draft';l.transcriptMd='OLD';l.transcriptDraftMd='DRAFT';l.transcriptStatus='draft';delete l.version
    expect((await as('owner',()=>admin.saveLesson({id:'l2',tierId:l.tierId,moduleId:l.moduleId,title:l.title,summary:l.summary,uploadKey:crypto.randomUUID(),durationSeconds:70}))).ok).toBe(true)
    expect((await as('owner',()=>admin.discardTranscript('l2'))).ok).toBe(true)
    expect(lesson('l2')).toMatchObject({transcriptMd:'OLD',transcriptStatus:'none'})
    expect((await as('owner',()=>admin.setStatus('l2','published'))).ok).toBe(false)
    // Approving a new text clears the mark, and the lesson can be published again.
    expect((await as('owner',()=>admin.approveTranscript('l2','NEW'))).ok).toBe(true)
    expect(lesson('l2').transcriptReplaced).toBeUndefined()
    expect((await as('owner',()=>admin.setStatus('l2','published'))).ok).toBe(true)
  })
})

describe('Sprint 5.9a - discard draft (owner only)',()=>{
  const setDraft=(id:string,approved?:string)=>{const l=lesson(id);l.status='draft';l.transcriptMd=approved;l.transcriptDraftMd='DRAFT';l.transcriptStatus='draft'}
  it('the owner discards the draft; approved text stays and the item can be published again',async()=>{
    setDraft('l2','APPROVED')
    expect(await as('assistant',()=>admin.discardTranscript('l2'))).toMatchObject({ok:false,error:expect.stringContaining('team')})
    expect(lesson('l2').transcriptDraftMd).toBe('DRAFT')
    expect((await as('owner',()=>admin.discardTranscript('l2'))).ok).toBe(true)
    expect(lesson('l2')).toMatchObject({transcriptMd:'APPROVED',transcriptStatus:'approved'})
    expect(lesson('l2').transcriptDraftMd).toBeUndefined()
    expect((await as('owner',()=>admin.setStatus('l2','published'))).ok).toBe(true)
  })
  it('with no approved text it goes back to "No transcript yet" and still cannot be published',async()=>{
    setDraft('l2',undefined)
    expect((await as('owner',()=>admin.discardTranscript('l2'))).ok).toBe(true)
    expect(lesson('l2').transcriptStatus).toBe('none')
    expect((await as('owner',()=>admin.setStatus('l2','published'))).ok).toBe(false)
  })
  it('an item with no draft gives a plain refusal',async()=>{
    const l=lesson('l3');delete l.transcriptDraftMd
    expect(await as('owner',()=>admin.discardTranscript('l3'))).toEqual({ok:false,error:'There is no draft to discard.'})
  })
})

describe('Sprint 5.9a - publish blockers name the right item type',()=>{
  it('audio says audio, a lesson says lesson, and a lesson without audio is blocked',async()=>{
    const a=audio('a2');a.status='draft';a.transcriptStatus='none'
    expect(await as('owner',()=>admin.setStatus('a2','published'))).toEqual({ok:false,error:'This audio needs a title and an approved transcript before it can be published.'})
    const l=lesson('l2');l.status='draft';l.transcriptStatus='approved';l.durationSeconds=0;delete l.audioFileId
    expect(await as('owner',()=>admin.setStatus('l2','published'))).toEqual({ok:false,error:'A lesson needs a title, audio and an approved transcript before it can be published.'})
  })
})
