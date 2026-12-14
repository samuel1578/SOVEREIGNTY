import {describe,it,expect,vi,afterEach,beforeEach} from 'vitest'
import {render,cleanup,screen,fireEvent,waitFor,within} from '@testing-library/react'
import {SWRConfig} from 'swr'
import {AdminContext,type Data} from '@/components/admin/shared'
import type {ActivityEntry} from '@/lib/types'

// Admin polish 2: Admin → Activity loads 25 at a time from the server with a cursor; empty and error states.
const api=vi.hoisted(()=>({listActivity:vi.fn()}))
vi.mock('@/app/actions/admin',()=>api)
import {Activity} from '@/components/admin/people'

type Args={cursor?:string}|undefined
const row=(i:number):ActivityEntry=>({id:String(i),actorName:'Ama',action:'Saved',target:'Lesson '+i,createdAt:new Date(Date.UTC(2026,11,14,12)-i*60_000).toISOString()})
const d={people:[{id:'o',name:'Ama',email:'a@example.test',role:'owner'}]} as unknown as Data
const page=()=>render(<SWRConfig value={{provider:()=>new Map(),dedupingInterval:0}}><AdminContext.Provider value={{d,owner:true,run:async()=>true,confirm:()=>{}}}><Activity/></AdminContext.Provider></SWRConfig>)
const bodyRows=()=>document.querySelectorAll('tbody tr').length
const first={ok:true,data:{rows:Array.from({length:25},(_,i)=>row(i)),next:'C1'}}
beforeEach(()=>api.listActivity.mockReset())
afterEach(cleanup)

describe('Admin → Activity',()=>{
  it('shows the first 25, and Load more asks for the next page with the cursor and appends it',async()=>{
    api.listActivity.mockImplementation(async(f:Args)=>f?.cursor?{ok:true,data:{rows:Array.from({length:5},(_,i)=>row(25+i)),next:null}}:first)
    page()
    await waitFor(()=>expect(bodyRows()).toBe(25))
    expect(api.listActivity).toHaveBeenLastCalledWith({})
    expect(screen.getByRole('status').textContent).toBe('Showing 25 entries')
    fireEvent.click(screen.getByRole('button',{name:'Load more'}))
    await waitFor(()=>expect(bodyRows()).toBe(30))
    expect(api.listActivity).toHaveBeenLastCalledWith({cursor:'C1'})
    expect(api.listActivity.mock.calls.map(c=>c[0])).toEqual(expect.arrayContaining([{},{cursor:'C1'}]))
    expect(api.listActivity.mock.calls.every(c=>c[0]!==undefined)).toBe(true)
    expect(screen.queryByRole('button',{name:'Load more'})).toBeNull()
    expect(screen.getByRole('status').textContent).toBe('Showing 30 entries · that’s everything')
  })
  it('filters go to the server and start again from the first page',async()=>{
    api.listActivity.mockResolvedValue({ok:true,data:{rows:[row(0)],next:null}})
    page()
    await waitFor(()=>expect(bodyRows()).toBe(1))
    fireEvent.change(screen.getByRole('combobox',{name:'What'}),{target:{value:'Status'}})
    await waitFor(()=>expect(api.listActivity).toHaveBeenLastCalledWith({what:'Status'}))
    fireEvent.change(screen.getByLabelText('From'),{target:{value:'2026-12-01'}})
    await waitFor(()=>expect(api.listActivity).toHaveBeenLastCalledWith({what:'Status',from:'2026-12-01'}))
  })
  it('empty: a plain sentence with no filters; with filters, a way to clear them',async()=>{
    api.listActivity.mockResolvedValue({ok:true,data:{rows:[],next:null}})
    page()
    expect(await screen.findByText('No activity yet. Changes the team makes in admin will appear here.')).toBeTruthy()
    fireEvent.change(screen.getByRole('combobox',{name:'Who'}),{target:{value:'System'}})
    expect(await screen.findByText('No activity matches these filters.')).toBeTruthy()
    expect(api.listActivity).toHaveBeenLastCalledWith({who:'System'})
    fireEvent.click(within(document.querySelector('.empty-state')!).getByRole('button',{name:'Clear filters'}))
    expect(await screen.findByText('No activity yet. Changes the team makes in admin will appear here.')).toBeTruthy()
    expect((screen.getByRole('combobox',{name:'Who'}) as HTMLSelectElement).value).toBe('')
  })
  it('a failed first load shows the retry panel with the reason, and retry loads the page',async()=>{
    api.listActivity.mockResolvedValueOnce({ok:false,error:'Only the owner can see the activity log.'}).mockResolvedValue({ok:true,data:{rows:[row(0)],next:null}})
    page()
    expect(await screen.findByText('Details: Only the owner can see the activity log.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button',{name:/try again/i}))
    await waitFor(()=>expect(bodyRows()).toBe(1))
  })
  it('a failed Load more keeps the rows and offers Try again in an alert',async()=>{
    api.listActivity.mockImplementation(async(f:Args)=>f?.cursor?{ok:false,error:'This list has changed. Start again from the newest activity.'}:first)
    page()
    await waitFor(()=>expect(bodyRows()).toBe(25))
    fireEvent.click(screen.getByRole('button',{name:'Load more'}))
    const alert=await screen.findByRole('alert')
    expect(alert.textContent).toContain('Couldn\'t load more activity. This list has changed.')
    expect(bodyRows()).toBe(25)
    expect(within(alert).getByRole('button',{name:'Try again'})).toBeTruthy()
  })
})
