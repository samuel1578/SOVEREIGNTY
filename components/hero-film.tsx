'use client'
import {useEffect,useRef,useState,useSyncExternalStore} from 'react'
import {Volume2,Pause,Play,ArrowDown} from 'lucide-react'

// D1 (docs/DECISIONS.md, amended 22 Dec 2026) — the final hero film. One file per device, chosen on the client:
// the other is never requested. Plays once, muted, and holds its last frame. Reduced motion, Save-Data, a blocked
// autoplay or a video error show the calm final frame (`-end.jpg`) instead.

type Device='desktop'|'mobile'
/** The film's lifecycle. poster: server-rendered first frame, no video yet · playing: the video is shown (playing or
 *  paused) · held: it ended and holds its last frame · still: the end still, no video shown. */
type Phase='poster'|'playing'|'held'|'still'
type NavigatorWithConnection=Navigator&{connection?:{saveData?:boolean}}

/** Same query in CSS (app/globals.css, Hero film) and in the poster's <picture>. */
const MOBILE='(max-aspect-ratio: 3/4), (max-width: 767px)'
const REDUCE='(prefers-reduced-motion: reduce)'
/** The hero files are served as immutable (next.config.mjs). Bump this when a file is replaced under the same name. */
const VERSION='1'
const file=(name:string)=>`/video/hero/${name}?v=${VERSION}`
const MEDIA:Record<Device,{video:string;poster:string;end:string}>={
  desktop:{video:file('hero-desktop.mp4'),poster:file('hero-desktop-poster.jpg'),end:file('hero-desktop-end.jpg')},
  mobile:{video:file('hero-mobile.mp4'),poster:file('hero-mobile-poster.jpg'),end:file('hero-mobile-end.jpg')},
}
const DESCRIPTION='Opening film: a woman wearing a dark visor stands on a neon-lit city street at night. It ends on her smiling face in front of a calm, sunlit sea.'

/** What the client decides before any video loads: the device, and whether to skip autoplay (reduced motion or
 *  Save-Data). Read once per page load, so rotating the phone never switches files. The server has no answer (null). */
type Env={device:Device;autoplay:boolean}
let env:Env|null=null
const readEnv=():Env=>env??={
  device:matchMedia(MOBILE).matches?'mobile':'desktop',
  autoplay:!matchMedia(REDUCE).matches&&(navigator as NavigatorWithConnection).connection?.saveData!==true,
}
const noSubscribe=()=>()=>{}

export function HeroFilm(){
  const ref=useRef<HTMLVideoElement>(null)
  /** Each play() call takes a number; a rejection from an older call is ignored. */
  const attempt=useRef(0)
  const client=useSyncExternalStore(noSubscribe,readEnv,()=>null)
  const device=client?.device??null
  const [state,setPhase]=useState<Phase>('poster')
  // No autoplay: the end still, until the visitor asks for the film.
  const phase:Phase=state==='poster'&&client&&!client.autoplay?'still':state
  const [paused,setPaused]=useState(false)
  const [heard,setHeard]=useState(false)

  useEffect(()=>{
    const v=ref.current;if(!v||!client?.autoplay)return
    // React does not reliably reflect `muted` to the element, and autoplay needs it before the source loads.
    v.defaultMuted=true;v.muted=true
    v.src=MEDIA[client.device].video
    const id=++attempt.current
    v.play().catch(()=>{if(id===attempt.current)setPhase('still')})
  },[client])

  /** "Experience it with sound": from the start, unmuted. Loads the film first if it was never loaded or failed. */
  function withSound(){
    const v=ref.current;if(!v||!device)return
    if(!v.getAttribute('src')||v.error)v.src=MEDIA[device].video
    v.currentTime=0;v.muted=false
    const id=++attempt.current
    v.play().then(()=>{if(id===attempt.current)setHeard(true)},()=>{if(id===attempt.current)v.muted=true})
  }
  function togglePause(){
    const v=ref.current;if(!v)return
    if(v.paused){const id=++attempt.current;v.play().catch(()=>{if(id===attempt.current)setPaused(true)})}
    else v.pause()
  }

  return <section className={'film hero-film'+(phase==='playing'&&!paused?' is-playing':'')} data-phase={phase} data-device={device??undefined}>
    <h1 className="sr-only">Reset to Sovereignty</h1>
    {/* The LCP element. One <picture> so each device fetches only its own file; under reduced motion it is the end
        still from first paint. C-09: static assets, not next/image. */}
    <picture>
      <source media={`${REDUCE} and (max-aspect-ratio: 3/4), ${REDUCE} and (max-width: 767px)`} srcSet={MEDIA.mobile.end}/>
      <source media={REDUCE} srcSet={MEDIA.desktop.end}/>
      <source media={MOBILE} srcSet={MEDIA.mobile.poster}/>
      <img className="hero-poster" src={MEDIA.desktop.poster} alt={DESCRIPTION} width={1280} height={720} fetchPriority="high"/>
    </picture>
    {/* No src until the client picks the device. Shown from its first painted frame; on `ended` it keeps the last one. */}
    <video ref={ref} aria-hidden tabIndex={-1} autoPlay muted playsInline preload="metadata"
      onPlaying={()=>{setPhase('playing');setPaused(false)}}
      onPause={()=>setPaused(true)}
      onEnded={()=>setPhase('held')}
      onError={()=>setPhase('still')}/>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    {phase==='still'&&device&&<img className="hero-still" src={MEDIA[device].end} alt="" aria-hidden decoding="async"/>}
    <div className="film-scrim"/>
    <div className="film-dock">
      <div className="film-track">
        {phase==='playing'&&<button className="round" aria-label={paused?'Play the film':'Pause the film'} onClick={togglePause}>{paused?<Play/>:<Pause/>}</button>}
      </div>
      <a className="down" href="#welcome" aria-label="Welcome"><ArrowDown size={16}/></a>
      <button className="glass sound" onClick={withSound}><Volume2 size={16} aria-hidden/> {heard?'Replay with sound':'Experience it with sound'}</button>
    </div>
  </section>
}
