import {describe,it,expect} from 'vitest'
import {copy,verbatimKeys,COPY} from '@/lib/copy'
import fixture from '@/lib/copy.verbatim.json'

// PLAN.md Sprint 1.1 task 2 — the client's own words must render exactly as she supplied them.
// lib/copy.verbatim.json holds her originals, keyed by named copy key. A verbatim key without a
// fixture entry is reported as pending (todo), not failed: her text hasn't arrived yet.
const originals:Record<string,string>=fixture

describe('verbatim client copy', ()=>{
  for(const key of verbatimKeys){
    if(Object.hasOwn(originals,key))it(`${key} matches her original exactly`, ()=>{expect(copy(key)).toBe(originals[key])})
    else it.todo(`${key} — pending her original`)
  }
  it('fixture only names verbatim keys', ()=>{
    for(const key of Object.keys(originals)){
      expect(Object.hasOwn(COPY,key),`${key} is not a copy key`).toBe(true)
      expect((verbatimKeys as string[]).includes(key),`${key} is not marked verbatim`).toBe(true)
    }
  })
})
