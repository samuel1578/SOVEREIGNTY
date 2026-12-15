import {MODE_NAMES,type GuideStep,type Mode} from './steps'

// The owner's admin guide: her saved answers, and the text sent on WhatsApp or copied. Pure, so it is tested directly.
export const RESULTS=['worked','wrong','skipped'] as const
export type Result=typeof RESULTS[number]
export const RESULT_NAMES:Record<Result,string>={worked:'Worked',wrong:'Something went wrong',skipped:'Skipped'}
export type Answer={result?:Result;notes:Record<number,string>}
export type Saved={step:number;mode:Mode|null;answers:Record<string,Answer>}
export const EMPTY:Saved={step:0,mode:null,answers:{}}

/** True once a step has a result or any written answer. */
export const answered=(a:Answer|undefined)=>!!a&&(!!a.result||Object.values(a.notes).some(n=>n.trim()))
export const anyAnswers=(s:Saved)=>Object.values(s.answers).some(answered)

/** Whatever storage held, made safe to use: unknown or broken parts are dropped. */
export function parseSaved(raw:unknown,steps:readonly GuideStep[]):Saved{
  if(!raw||typeof raw!=='object')return EMPTY
  const o=raw as Record<string,unknown>,ids=new Set(steps.map(s=>s.id))
  const step=Number.isInteger(o.step)&&(o.step as number)>=0?o.step as number:0
  const mode=o.mode==='cover'||o.mode==='inner'||o.mode==='desktop'?o.mode:null
  const answers:Record<string,Answer>={}
  if(o.answers&&typeof o.answers==='object')for(const [id,a] of Object.entries(o.answers as Record<string,unknown>)){
    if(!ids.has(id)||!a||typeof a!=='object')continue
    const x=a as Record<string,unknown>,notes:Record<number,string>={}
    if(x.notes&&typeof x.notes==='object')for(const [k,v] of Object.entries(x.notes as Record<string,unknown>))if(typeof v==='string'&&/^\d+$/.test(k))notes[Number(k)]=v.slice(0,4000)
    answers[id]={result:(RESULTS as readonly unknown[]).includes(x.result)?x.result as Result:undefined,notes}
  }
  return {step,mode,answers}
}

/** One block per step, in order. Steps with nothing recorded say so. */
export function summaryBlocks(s:Saved,steps:readonly GuideStep[]):string[]{
  return steps.filter(st=>st.questions.length).map((st,i)=>{
    const a=s.answers[st.id],lines=[`${i+1}. ${st.title}`,`Result: ${a?.result?RESULT_NAMES[a.result]:'Not answered'}`]
    st.questions.forEach((q,qi)=>{const n=a?.notes[qi]?.trim();if(n)lines.push(`Q: ${q}`,`A: ${n}`)})
    return lines.join('\n')
  })
}
export const summaryHeader=(mode:Mode|null)=>`Admin guide answers\nTested on: ${mode?MODE_NAMES[mode]:'Not chosen'}`
export const summaryText=(s:Saved,steps:readonly GuideStep[])=>[summaryHeader(s.mode),...summaryBlocks(s,steps)].join('\n\n')

/** wa.me links stay well under the ~2,000-character URL length that every phone and browser accepts. */
export const WA_LIMIT=1800
const enc=(t:string)=>encodeURIComponent(t).length
export const waLink=(number:string,text:string)=>`https://wa.me/${number}?text=${encodeURIComponent(text)}`

/** Splits the summary into messages whose encoded text fits `limit`, keeping whole steps together where it can.
 *  More than one → each starts "Part n of m". */
export function splitMessages(header:string,blocks:string[],limit=WA_LIMIT):string[]{
  const room=limit-enc('Part 99 of 99\n')
  const pieces=blocks.flatMap(b=>enc(b)<=room-enc(header+'\n\n')?[b]:cut(b,room-enc(header+'\n\n')))
  const parts:string[][]=[]
  let cur:string[]=[]
  for(const p of pieces){
    const next=[header,...cur,p].join('\n\n')
    if(cur.length&&enc(next)>room){parts.push(cur);cur=[p]}else cur.push(p)
  }
  if(cur.length||!parts.length)parts.push(cur)
  const total=parts.length
  return parts.map((p,i)=>(total>1?`Part ${i+1} of ${total}\n`:'')+[header,...p].join('\n\n'))
}
/** A block too long for one message, cut at line breaks, then at spaces, then anywhere. */
function cut(text:string,room:number):string[]{
  const out:string[]=[]
  let cur=''
  for(const word of text.split(/(?<=[\n ])/)){
    for(let w=word;w;){
      if(enc(cur+w)<=room){cur+=w;w='';continue}
      if(cur){out.push(cur.trimEnd());cur='';continue}
      // By code point, so an emoji is never split in half (encodeURIComponent throws on half a pair).
      const cps=[...w];let n=cps.length;while(n>1&&enc(cps.slice(0,n).join(''))>room)n=Math.floor(n*.8)
      out.push(cps.slice(0,n).join(''));w=cps.slice(n).join('')
    }
  }
  if(cur.trim())out.push(cur.trimEnd())
  return out
}
