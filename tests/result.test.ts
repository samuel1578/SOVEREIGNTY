import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest'
import {result,guard} from '@/lib/services/store'
import {UserError} from '@/lib/services/errors'
import {as} from './helpers'

// SECURITY-REVIEW.md F-08
describe('result()', ()=>{
  const log=vi.spyOn(console,'error')
  beforeEach(()=>{log.mockReset().mockImplementation(()=>{})})
  afterEach(()=>{log.mockReset()})
  it('awaits: an async denial is ok:false, and the work after it does not run', async()=>{
    const write=vi.fn()
    const r=await as('member',()=>result(async()=>{await Promise.resolve();guard();write()}))
    expect(r).toEqual({ok:false,error:'This area is for the Reset to Sovereignty team only.'})
    expect(write).not.toHaveBeenCalled()
    expect((await result(async()=>{throw new UserError('denied')})).ok).toBe(false)
  })
  it('awaits: async data arrives as data, not as a Promise', async()=>{
    expect(await result(async()=>({a:1}))).toEqual({ok:true,data:{a:1}})
    expect(await result(()=>2)).toEqual({ok:true,data:2})
  })
  it.each([['sync',()=>{throw new Error('duplicate key value violates "media_assets_pkey" on db.internal')}],['async',async()=>{throw new Error('duplicate key value violates "media_assets_pkey" on db.internal')}],['not an Error',()=>{throw 'db.internal down'}],['TypeError',()=>{(undefined as unknown as string).trim()}]] as [string,()=>unknown][])
  ('hides an unexpected exception (%s) behind a reference that is in the server log', async(_,fn)=>{
    const r=await result(fn)
    if(r.ok)throw Error('expected a failure')
    const ref=r.error.match(/^Something went wrong on our side\. Please try again\. \(Reference ([0-9a-f]{8})\)$/)?.[1]
    expect(ref).toBeTruthy()
    expect(JSON.stringify(r)).not.toMatch(/duplicate|db\.internal|trim|undefined/)
    expect(log).toHaveBeenCalledTimes(1)
    expect(String(log.mock.calls[0][0])).toContain(ref)
    expect(log.mock.calls[0][1]).toBeTruthy()
  })
  it('keeps messages written for people, with their fields, and does not log them', async()=>{
    expect(await result(()=>{throw new UserError('Pick a title.',{title:'Required'})})).toEqual({ok:false,error:'Pick a title.',fieldErrors:{title:'Required'}})
    expect(log).not.toHaveBeenCalled()
  })
})
