import {describe,it,expect} from 'vitest'
import {render} from '@testing-library/react'
import {Words} from '@/components/story'

// PLAN.md Sprint 1.1 risk — the scroll word-lighting effect splits copy into spans. It must not lose
// or alter punctuation in her text: em dashes, ellipses, non-breaking spaces and comma-separated lists.
describe('Words (home word-span effect)', ()=>{
  it('keeps em dashes, ellipses, non-breaking spaces and commas intact', ()=>{
    const s='Overwhelmed... but you are not the avatar — you are the awareness… beneath the stress, the pressure, and the noise. Reset to Sovereignty.'
    const {container}=render(<Words s={s}/>)
    const p=container.querySelector('p.story-words')!
    // Each word is a span followed by one space; joining the text gives the original back.
    expect(p.textContent?.trim()).toBe(s)
    expect(p.textContent).toContain('—')
    expect(p.textContent).toContain('…')
    expect(p.textContent).toContain('...')
    expect(p.textContent).toContain('the stress, the pressure, and the noise.')
    // A non-breaking space is not a word break: "Reset to" stays one span.
    expect(Array.from(p.querySelectorAll('.w')).some(w=>w.textContent==='Reset to ')).toBe(true)
  })
})
