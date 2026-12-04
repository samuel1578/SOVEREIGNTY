import {describe,it,expect} from 'vitest'
import {lessons,modules,tiers} from '@/lib/mocks/catalog'

// D28 (PLAN.md DQ1) — the demo must not show an empty module. Drafts stay hidden (D25).
describe('D28 — demo catalogue', ()=>{
  it('gives every module of every published tier at least one published sample lesson', ()=>{
    for(const tier of tiers.filter(t=>t.status==='published'))
      for(const m of modules.filter(m=>m.tierId===tier.id))
        expect(lessons.some(l=>l.moduleId===m.id&&l.status==='published'),`${tier.id} / ${m.id} is empty`).toBe(true)
  })
  it('keeps other sample lessons as drafts', ()=>{
    expect(lessons.filter(l=>l.status==='draft').length).toBeGreaterThan(0)
  })
})
