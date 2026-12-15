'use client'
import './guide.css'
import {useEffect,useRef,useState,useSyncExternalStore,type KeyboardEvent,type RefObject} from 'react'
import {ArrowLeft,ArrowRight,Check,ExternalLink,Laptop,ListOrdered,RotateCcw,Smartphone,Tablet} from 'lucide-react'
import {MODES,MODE_NAMES,SEND_TITLE,type GuideStep,type Mode} from '@/lib/guide/steps'
import {EMPTY,RESULTS,RESULT_NAMES,answered,anyAnswers,parseSaved,splitMessages,summaryBlocks,summaryHeader,summaryText,waLink,type Answer,type Result,type Saved} from '@/lib/guide/summary'

// The owner's admin guide (/guide/[token]): the wizard. Progress, testing mode and answers live in this browser's
// localStorage only; every read and write is guarded, so the guide still works (unsaved) when storage is blocked.
export const GUIDE_KEY='rts-admin-guide'
type Snap={saved:Saved;stored:boolean}

function createStore(steps:readonly GuideStep[]){
  let snap:Snap|undefined
  const subs=new Set<()=>void>()
  const notify=()=>subs.forEach(f=>f())
  const write=(saved:Saved,remove=false)=>{
    let stored=true
    try{if(remove)window.localStorage.removeItem(GUIDE_KEY);else window.localStorage.setItem(GUIDE_KEY,JSON.stringify(saved))}catch{stored=false}
    snap={saved,stored};notify()
  }
  return {
    subscribe:(f:()=>void)=>{subs.add(f);return ()=>{subs.delete(f)}},
    get:():Snap=>{
      if(snap)return snap
      let raw:string|null=null,stored=true
      try{raw=window.localStorage.getItem(GUIDE_KEY)}catch{stored=false}
      let saved=EMPTY
      try{if(raw)saved=parseSaved(JSON.parse(raw),steps)}catch{/* unreadable: start fresh */}
      snap={saved,stored}
      return snap
    },
    set:(saved:Saved)=>write(saved),
    clear:()=>write(EMPTY,true),
  }
}
const loading=()=>null

const MODE_ICONS={cover:Smartphone,inner:Tablet,desktop:Laptop}
const phone=(m:Mode|null)=>m==='cover'||m==='inner'

export function GuideWizard({steps,testing,whatsapp}:{steps:readonly GuideStep[];testing:boolean;whatsapp?:string}){
  const [store]=useState(()=>createStore(steps))
  const snap=useSyncExternalStore(store.subscribe,store.get,loading)
  const [dir,setDir]=useState<'next'|'back'|'none'>('none')
  const [note,setNote]=useState('')
  const [listOpen,setListOpen]=useState(false)
  const [confirming,setConfirming]=useState(false)
  const headRef=useRef<HTMLHeadingElement>(null)
  const moved=useRef(false)
  const step=snap?.saved.step
  // Focus follows the step only after she moves, never on first load.
  useEffect(()=>{if(moved.current){moved.current=false;headRef.current?.focus()}},[step])

  if(!snap)return <div className="gw gw-loading" aria-busy="true"><p role="status">Loading your progress…</p></div>

  const {saved,stored}=snap
  const total=steps.length+(testing?1:0)
  const at=Math.min(saved.step,total)
  const update=(next:Saved,msg='Saved')=>{store.set(next);setNote(msg)}
  const go=(i:number)=>{
    const to=Math.max(0,Math.min(total,i))
    if(to===at)return
    moved.current=true
    setDir(to>at?'next':'back')
    setListOpen(false)
    update({...saved,step:to})
  }
  const setMode=(mode:Mode)=>update({...saved,mode})
  const setAnswer=(id:string,a:Answer)=>update({...saved,answers:{...saved.answers,[id]:a}})
  const restart=()=>{moved.current=true;setDir('back');setConfirming(false);store.clear();setNote('Cleared. You are back at the start.')}
  const label=at===0?'Before you start':`Step ${at} of ${total}`
  const current=at>=1&&at<=steps.length?steps[at-1]:undefined
  const sliderKeys=(e:KeyboardEvent)=>{
    const to={ArrowRight:at+1,ArrowUp:at+1,ArrowLeft:at-1,ArrowDown:at-1,Home:0,End:total,PageUp:at+1,PageDown:at-1}[e.key]
    if(to===undefined)return
    e.preventDefault();go(to)
  }
  const title=(i:number)=>i===0?'Welcome':i<=steps.length?steps[i-1].title:SEND_TITLE
  const status=!stored?'Not saved: this browser isn\'t keeping your progress. It will be lost when you close the page.':note

  return <div className="gw">
    <div className="gw-bar">
      <div className="gw-progress-row">
        <span className="gw-label">{label}</span>
        <label className="gw-mode-pick"><span>{testing?'Testing on':'Reading on'}</span>
          <select value={saved.mode??''} onChange={e=>setMode(e.target.value as Mode)}>
            <option value="" disabled>Choose a screen</option>
            {MODES.map(m=><option key={m} value={m}>{MODE_NAMES[m]}</option>)}
          </select>
        </label>
      </div>
      <div className="gw-track" role="slider" tabIndex={0} aria-label="Guide progress" aria-valuemin={0} aria-valuemax={total} aria-valuenow={at} aria-valuetext={`${label}: ${title(at)}`} onKeyDown={sliderKeys}>
        <span className="gw-fill" style={{transform:`scaleX(${total?at/total:0})`}}/>
      </div>
      <p className="gw-status" role="status">{status}</p>
    </div>

    <div className="gw-layout">
      <nav className="gw-list" aria-label="All steps">
        <button type="button" className="outline gw-list-toggle" aria-expanded={listOpen} aria-controls="gw-steps" onClick={()=>setListOpen(o=>!o)}><ListOrdered size={18} aria-hidden/>All steps</button>
        <ol id="gw-steps" className={listOpen?'open':undefined}>
          {Array.from({length:total+1},(_,i)=>{
            const done=testing&&i>=1&&i<=steps.length&&answered(saved.answers[steps[i-1].id])
            return <li key={i}><button type="button" aria-current={i===at?'step':undefined} onClick={()=>go(i)}>
              <span className="gw-n" aria-hidden>{i===0?'·':i}</span><span className="gw-t">{title(i)}</span>
              {done&&<><Check className="gw-check" size={16} aria-hidden/><span className="gw-sr"> (answered)</span></>}
            </button></li>
          })}
        </ol>
      </nav>

      <section key={at} className={`gw-step gw-${dir}`} aria-labelledby="gw-h">
        {at===0?<Welcome headRef={headRef} testing={testing} mode={saved.mode} setMode={setMode}/>
          :current?<StepView headRef={headRef} step={current} mode={saved.mode} testing={testing} answer={saved.answers[current.id]} setAnswer={a=>setAnswer(current.id,a)} chooseMode={()=>go(0)}/>
          :<Send headRef={headRef} steps={steps} saved={saved} whatsapp={whatsapp}/>}

        <div className="gw-nav">
          <button type="button" className="outline" onClick={()=>go(at-1)} disabled={at===0}><ArrowLeft size={18} aria-hidden/>Back</button>
          {at<total&&<button type="button" className="pill" onClick={()=>go(at+1)}>{at===0?'Start':'Next'}<ArrowRight size={18} aria-hidden/></button>}
        </div>
      </section>
    </div>

    <div className="gw-restart">
      {confirming
        ?<div role="group" aria-label="Start again?"><p>Clear your progress{testing?' and answers':''} on this device and start again?</p>
          <button type="button" className="outline" onClick={restart}>Yes, clear everything</button>
          <button type="button" className="textlink" onClick={()=>setConfirming(false)}>Keep my progress</button></div>
        :<button type="button" className="textlink" onClick={()=>setConfirming(true)}><RotateCcw size={16} aria-hidden/>Start again</button>}
    </div>
  </div>
}

type HeadRef={headRef:RefObject<HTMLHeadingElement|null>}

function Welcome({headRef,testing,mode,setMode}:HeadRef&{testing:boolean;mode:Mode|null;setMode:(m:Mode)=>void}){
  return <>
    <h2 id="gw-h" ref={headRef} tabIndex={-1}>Welcome to your admin guide</h2>
    <p>This guide walks you through every part of your admin, one step at a time. Each step explains what an area is for, gives you a few things to try, and links straight to the right page. Links open in a new tab, so this guide stays where you left it.</p>
    {testing
      ?<p>While you test, each step asks a few short questions. Your answers are kept on this device as you go, and at the end you can send them all to us in one go.</p>
      :<p>Come back any time you need a reminder of how something works.</p>}
    <fieldset className="gw-modes">
      <legend>{testing?'Choose your testing mode':'Which screen are you using?'}</legend>
      <p className="fine">Each step gives a tip for this screen. You can change it at any time from the top of the guide.</p>
      {MODES.map(m=>{const I=MODE_ICONS[m];return <label key={m} className="gw-mode"><input type="radio" name="gw-mode" value={m} checked={mode===m} onChange={()=>setMode(m)}/><I size={20} aria-hidden/><span>{MODE_NAMES[m]}</span></label>})}
    </fieldset>
    {mode==='inner'&&<p className="gw-tip">Unfolded, it helps to open the admin and this guide side by side: open the admin from a link, then drag it to one half of the screen.</p>}
  </>
}

function StepView({headRef,step,mode,testing,answer,setAnswer,chooseMode}:HeadRef&{step:GuideStep;mode:Mode|null;testing:boolean;answer?:Answer;setAnswer:(a:Answer)=>void;chooseMode:()=>void}){
  const a=answer??{notes:{}}
  return <>
    <h2 id="gw-h" ref={headRef} tabIndex={-1}>{step.title}</h2>
    {step.bestOnDesktop&&phone(mode)&&<p className="gw-desk"><Laptop size={18} aria-hidden/><span><b>Best on desktop.</b> This area has a lot on screen. Try it here, and do longer work on a computer.</span></p>}
    {mode?<p className="gw-tip"><b>Tip for {MODE_NAMES[mode]}:</b> {step.tips[mode]}</p>
      :<p className="gw-tip">Choose your screen to see a tip for it. <button type="button" className="textlink" onClick={chooseMode}>Choose a screen</button></p>}
    <p className="gw-intro">{step.intro}</p>
    {!!step.tasks.length&&<><h3>Try it</h3>
      <ol className="gw-tasks">{step.tasks.map((t,i)=><li key={i}><span>{t.text}</span>
        {t.href&&<a className="gw-open" href={t.href} target="_blank" rel="noopener noreferrer">{t.href.startsWith('/admin')?'Open in admin':'Open page'}<ExternalLink size={15} aria-hidden/><span className="gw-sr"> (opens in a new tab)</span></a>}
      </li>)}</ol></>}
    <h3>{step.tasks.length?'Good to know':'Planned'}</h3>
    <ul className="gw-notes">{step.notes.map(n=><li key={n}>{n}</li>)}</ul>
    {testing&&<div className="gw-questions">
      <h3>Questions for you</h3>
      {step.questions.map((q,i)=><div className="field" key={q}>
        <label htmlFor={`gw-q-${step.id}-${i}`}>{q}</label>
        <textarea id={`gw-q-${step.id}-${i}`} rows={3} value={a.notes[i]??''} onChange={e=>setAnswer({...a,notes:{...a.notes,[i]:e.target.value}})}/>
      </div>)}
      <fieldset className="gw-result"><legend>How did this step go?</legend>
        {RESULTS.map(r=><label key={r}><input type="radio" name={`gw-r-${step.id}`} value={r} checked={a.result===r} onChange={()=>setAnswer({...a,result:r as Result})}/><span>{RESULT_NAMES[r]}</span></label>)}
      </fieldset>
    </div>}
  </>
}

function Send({headRef,steps,saved,whatsapp}:HeadRef&{steps:readonly GuideStep[];saved:Saved;whatsapp?:string}){
  const [copied,setCopied]=useState('')
  const text=summaryText(saved,steps)
  const parts=whatsapp?splitMessages(summaryHeader(saved.mode),summaryBlocks(saved,steps)):[]
  const copy=async()=>{
    try{await navigator.clipboard.writeText(text);setCopied('Copied. Paste your answers into a message to us.')}
    catch{setCopied('Couldn\'t copy automatically. Select the text below and copy it.')}
  }
  return <>
    <h2 id="gw-h" ref={headRef} tabIndex={-1}>{SEND_TITLE}</h2>
    {!anyAnswers(saved)
      ?<p className="gw-empty">No answers yet. Go back through the steps and answer the questions, then come back here to send them.</p>
      :<p>Here is everything you wrote, step by step. Check it, then send it.</p>}
    <p className="fine">Tested on: {saved.mode?MODE_NAMES[saved.mode]:'Not chosen'}</p>
    <div className="gw-summary">{steps.filter(s=>s.questions.length).map(s=>{const a=saved.answers[s.id];return <section key={s.id} aria-label={s.title}>
      <h3>{s.title}</h3>
      <p><b>Result:</b> {a?.result?RESULT_NAMES[a.result]:'Not answered'}</p>
      {s.questions.map((q,i)=>a?.notes[i]?.trim()?<p key={i}><b>{q}</b><br/>{a.notes[i]}</p>:null)}
    </section>})}</div>
    <div className="gw-send">
      {parts.map((p,i)=><a key={i} className="pill" href={waLink(whatsapp!,p)} target="_blank" rel="noopener noreferrer">{parts.length>1?`Send part ${i+1} of ${parts.length} on WhatsApp`:'Send on WhatsApp'}<span className="gw-sr"> (opens WhatsApp)</span></a>)}
      <button type="button" className="outline" onClick={()=>void copy()}>Copy answers</button>
    </div>
    {parts.length>1&&<p className="fine">Your answers are long, so they are split into {parts.length} messages. Send each part in turn.</p>}
    <p role="status" className="gw-status">{copied}</p>
    <label className="gw-text"><span>Your answers as text</span><textarea readOnly rows={8} value={text}/></label>
  </>
}
