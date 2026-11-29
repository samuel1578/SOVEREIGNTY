import {describe,it,expect} from 'vitest'
import {deployGuardError} from '@/lib/env-guard.mjs'

// PLAN.md Sprint 0.2 — the guard only fires for DEPLOY_TARGET=production.
describe('production build guard', ()=>{
  it('allows a review/demo build when DEPLOY_TARGET is unset or preview', ()=>{
    expect(deployGuardError({NEXT_PUBLIC_REVIEW:'1'})).toBeNull()
    expect(deployGuardError({DEPLOY_TARGET:'preview',NEXT_PUBLIC_REVIEW:'1'})).toBeNull()
  })
  it('fails production with review mode on', ()=>{
    const e=deployGuardError({DEPLOY_TARGET:'production',NEXT_PUBLIC_REVIEW:'1',NEXT_PUBLIC_USE_MOCKS:'false'})
    expect(e).toMatch(/NEXT_PUBLIC_REVIEW/)
    expect(e).not.toMatch(/NEXT_PUBLIC_USE_MOCKS is not/)
  })
  it('fails production when mocks are on (unset counts as on, like lib/config.ts)', ()=>{
    expect(deployGuardError({DEPLOY_TARGET:'production'})).toMatch(/NEXT_PUBLIC_USE_MOCKS/)
    expect(deployGuardError({DEPLOY_TARGET:'production',NEXT_PUBLIC_USE_MOCKS:'true'})).toMatch(/NEXT_PUBLIC_USE_MOCKS/)
  })
  it('names both problems when both are wrong', ()=>{
    const e=deployGuardError({DEPLOY_TARGET:'production',NEXT_PUBLIC_REVIEW:'1'})
    expect(e).toMatch(/NEXT_PUBLIC_REVIEW/);expect(e).toMatch(/NEXT_PUBLIC_USE_MOCKS/)
  })
  it('passes a clean production build', ()=>{
    expect(deployGuardError({DEPLOY_TARGET:'production',NEXT_PUBLIC_USE_MOCKS:'false'})).toBeNull()
  })
})
