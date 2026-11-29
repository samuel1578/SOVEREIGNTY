import Image from 'next/image'

/**
 * Menu emblem — the supplied /brand/hamburger-icon.png, kept whole.
 *
 * V3 (client feedback, PLAN.md Sprint 2.1): it read as a second logo, so it is now a quiet, static
 * background element. No auras, ripples, glow or breathing. Its size and opacity are set by the
 * `--sym-size` / `--sym-opacity` pair on `.hmenu` in menu.css.
 */
export function SovereigntySymbol({className=''}:{className?:string}){
  return <div className={'sym '+className} aria-hidden>
    <Image className="sym-art" src="/brand/hamburger-icon.png" alt="" width={1312} height={1199} loading="eager" sizes="(min-width: 1024px) 320px, (min-width: 768px) 25vw, 120px"/>
  </div>
}
