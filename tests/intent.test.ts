import {describe,it,expect} from 'vitest'
import {purchaseIntent,intentTier} from '@/lib/intent'

describe('tier purchase intent (C2)', ()=>{
  it('builds the canonical purchase: form', ()=>{
    expect(purchaseIntent('tier-2')).toBe('purchase:tier-2')
  })
  it('reads the purchase: form', ()=>{
    expect(intentTier('purchase:tier-1')).toBe('1')
    expect(intentTier(purchaseIntent('tier-3'))).toBe('3')
  })
  it('still accepts the old buy: alias', ()=>{
    expect(intentTier('buy:tier-2')).toBe('2')
  })
  it('rejects anything else', ()=>{
    for(const v of [null,undefined,'','purchase:tier-4','sell:tier-1','purchase:tier-1x','xpurchase:tier-1'])expect(intentTier(v)).toBeUndefined()
  })
})
