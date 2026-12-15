// D54 — the course admin screens: what each route reads, the flags they show, and the audio picker's cursor.
// Pure and browser-safe: the services build these shapes (mocks on or off) and the screens derive everything else here,
// so the words on screen and the tests come from one place.
import {formatDuration} from './format'
import type {AudioFile,AudioFilePage,CourseModule,Lesson,Tier} from './types'

/** A lesson as the tier and overview screens need it: no transcript text, no file details. */
export type CourseLesson=Pick<Lesson,'id'|'tierId'|'moduleId'|'title'|'status'|'durationSeconds'|'transcriptStatus'|'audioFileId'|'sortOrder'|'isPreview'>
/** /admin/courses */
export type CourseOverview={tiers:Tier[];modules:CourseModule[];lessons:CourseLesson[]}
/** /admin/courses/[tier] */
export type TierCourse={tier:Tier;modules:CourseModule[];lessons:CourseLesson[]}
/** /admin/courses/[tier]/[module] — `files` are the library files the module's lessons use. */
export type ModuleCourse={tier:Tier;module:CourseModule;modules:CourseModule[];lessons:Lesson[];files:AudioFile[]}
export type {AudioFile,AudioFilePage}

/** The audio picker's page size. */
export const AUDIO_PAGE=20
export const BAD_FILE_CURSOR='This list has changed. Start again from the newest files.'

// ---------- What a lesson still needs -------------------------------------------------------------------------------
export const hasAudio=(l:Pick<Lesson,'audioFileId'>)=>!!l.audioFileId
type Needs={title:boolean;audio:boolean;transcript:boolean}
/** The publish blockers of one lesson (the same rule as setStatus: a title, audio and an approved transcript). */
export function lessonNeeds(l:Pick<Lesson,'title'|'audioFileId'|'transcriptStatus'>):Needs{
  return {title:!l.title.trim(),audio:!hasAudio(l),transcript:l.transcriptStatus!=='approved'}
}
const blocked=(n:Needs)=>n.title||n.audio||n.transcript
/** Lessons that can't be published yet: no title, no audio or no approved transcript. */
export const needsAttention=(lessons:readonly CourseLesson[])=>lessons.filter(l=>blocked(lessonNeeds(l))).length

const plural=(n:number,one:string,many:string)=>`${n} ${n===1?one:many}`
export type Flag={kind:'audio'|'transcript'|'title'|'draft'|'ready'|'empty';text:string}
/** The flags beside a module on the tier screen, most urgent first. "Ready" only when nothing else applies. */
export function moduleFlags(m:Pick<CourseModule,'status'>,lessons:readonly CourseLesson[]):Flag[]{
  if(!lessons.length)return [{kind:'empty',text:'No lessons yet'}]
  const needs=lessons.map(lessonNeeds),flags:Flag[]=[]
  const audio=needs.filter(n=>n.audio).length,transcript=needs.filter(n=>!n.audio&&n.transcript).length,title=needs.filter(n=>n.title).length
  if(audio)flags.push({kind:'audio',text:`${plural(audio,'lesson needs','lessons need')} audio`})
  if(transcript)flags.push({kind:'transcript',text:`${plural(transcript,'transcript','transcripts')} to approve`})
  if(title)flags.push({kind:'title',text:`${plural(title,'lesson needs','lessons need')} a title`})
  if(m.status==='draft'||lessons.some(l=>l.status==='draft'))flags.push({kind:'draft',text:'Draft change'})
  return flags.length?flags:[{kind:'ready',text:'Ready'}]
}

const TRANSCRIPT:Record<string,string>={none:'No transcript yet',processing:'Transcript processing',draft:'Transcript to review',approved:'Transcript approved',failed:'Transcript failed'}
/** The transcript's state in words, as the lesson editor and list show it. */
export const transcriptText=(status:string)=>TRANSCRIPT[status]??TRANSCRIPT.none
/** One line under a lesson in the module's list: its audio, then its transcript. */
export function lessonLine(l:Pick<Lesson,'audioFileId'|'durationSeconds'|'transcriptStatus'>){
  return `${hasAudio(l)?`Audio · ${formatDuration(l.durationSeconds)}`:'Needs audio'} · ${TRANSCRIPT[l.transcriptStatus]??TRANSCRIPT.none}`
}

/** "Used in …" for a file in the picker. */
export function usedIn(f:Pick<AudioFile,'usedIn'>){
  if(!f.usedIn.length)return 'Not used yet'
  const [first,...rest]=f.usedIn
  return `Used in ${first.title}${rest.length?` and ${plural(rest.length,'other','others')}`:''}`
}
/** A file size for people: KB below a megabyte, else MB with one decimal. */
export function fileSize(bytes:number|null){
  if(!bytes)return ''
  return bytes<1_000_000?`${Math.max(1,Math.round(bytes/1000))} KB`:`${(bytes/1_000_000).toFixed(1)} MB`
}

// ---------- The picker's keyset cursor: the last file shown ------------------------------------------------------------
const SEP='|'
export const encodeFileCursor=(f:{createdAt:string;id:string})=>f.createdAt+SEP+f.id
/** null when the text isn't a cursor this module wrote. */
export function decodeFileCursor(s:string):{at:string;id:string}|null{
  const i=s.lastIndexOf(SEP)
  if(i<1)return null
  const at=s.slice(0,i),id=s.slice(i+1)
  if(!Number.isFinite(Date.parse(at))||!/^[A-Za-z0-9-]{1,64}$/.test(id))return null
  return {at,id}
}
/** One page from rows read newest first; asks for one more row than it shows, so it knows whether there is a next page. */
export function pageOf(rows:AudioFile[],max=AUDIO_PAGE):AudioFilePage{
  const files=rows.slice(0,max)
  return {files,next:rows.length>max&&files.length?encodeFileCursor(files[files.length-1]):null}
}
