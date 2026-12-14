import {describe,it,expect,vi} from 'vitest'
import {pageActivity,mockReader,encodeCursor,decodeCursor,ACTIVITY_PAGE,type ActivityReader} from '@/lib/activity-page'
import type {ActivityEntry} from '@/lib/types'

// Admin polish 2: keyset pages of 25 by (createdAt desc, id desc), no offset; filters read forward from the cursor.
const at=(i:number)=>new Date(Date.UTC(2026,11,14,12,0,0)-Math.floor(i/3)*60_000).toISOString()  // three rows share each minute
const row=(i:number,o:Partial<ActivityEntry>={}):ActivityEntry=>({id:String(1000-i).padStart(4,'0'),actorName:i%2?'Ama':'Kofi',action:i%5?'Saved':'Status',target:'T'+i,createdAt:at(i),...o})
const log=Array.from({length:80},(_,i)=>row(i))
/** Every page from the start, following `next`. */
async function all(read:ActivityReader,f={}){const pages=[];let c:string|null=null;do{const p=await pageActivity(read,f,c);pages.push(p);c=p.next}while(c&&pages.length<20);return pages}

describe('pageActivity',()=>{
  it('pages of 25, newest first by (createdAt, id), nothing repeated or skipped, and no next after the last',async()=>{
    const pages=await all(mockReader(log))
    expect(pages.map(p=>p.rows.length)).toEqual([25,25,25,5])
    expect(pages.at(-1)!.next).toBeNull()
    const ids=pages.flatMap(p=>p.rows.map(r=>r.id))
    expect(ids).toEqual(log.map(r=>r.id))
    expect(new Set(ids).size).toBe(80)
  })
  it('a log of exactly 25 is one page with no next (the 26th row is the proof of more)',async()=>{
    const p=await pageActivity(mockReader(log.slice(0,ACTIVITY_PAGE)),{},null)
    expect(p.rows).toHaveLength(25)
    expect(p.next).toBeNull()
  })
  it('the cursor is the last row shown, and the next page starts strictly after it, inside a tie too',async()=>{
    const first=await pageActivity(mockReader(log),{},null)
    expect(decodeCursor(first.next!)).toEqual({at:first.rows[24].createdAt,id:first.rows[24].id})
    // Row 24 shares its minute with row 25 (24/3 = 8, 25/3 = 8): the tie is split by id.
    expect(at(24)).toBe(at(25))
    expect((await pageActivity(mockReader(log),{},first.next)).rows[0].id).toBe(log[25].id)
  })
  it('never asks the reader for an offset: each read starts from a (createdAt, id) position',async()=>{
    const read=vi.fn(mockReader(log))
    await pageActivity(read,{},null,{batch:10})
    expect(read.mock.calls.map(c=>c[1])).toEqual([10,10,10])
    expect(read.mock.calls[0][0]).toBeNull()
    expect(read.mock.calls[1][0]).toEqual({at:log[9].createdAt,id:log[9].id})
  })
  it('filters by who and what across batches, and the pages still join up',async()=>{
    const pages=await all(mockReader(log),{who:'Ama',what:'Saved'})
    const want=log.filter(r=>r.actorName==='Ama'&&r.action==='Saved').map(r=>r.id)
    expect(pages.flatMap(p=>p.rows.map(r=>r.id))).toEqual(want)
    expect(pages[0].rows).toHaveLength(25)
  })
  it('from/to are whole UTC days: to starts the read at the next midnight, from stops it',async()=>{
    const days=[row(0,{id:'9',createdAt:'2026-12-15T00:00:00.000Z'}),row(1,{id:'8',createdAt:'2026-12-14T23:59:59.000Z'}),row(2,{id:'7',createdAt:'2026-12-13T00:00:00.000Z'}),row(3,{id:'6',createdAt:'2026-12-12T23:59:59.000Z'})]
    const read=vi.fn(mockReader(days))
    const p=await pageActivity(read,{from:'2026-12-13',to:'2026-12-14'},null)
    expect(p.rows.map(r=>r.id)).toEqual(['8','7'])
    expect(p.next).toBeNull()
    expect(read.mock.calls[0][0]).toEqual({at:'2026-12-15T00:00:00.000Z',id:null})
  })
  it('a narrow filter on a long log returns what it found within the scan limit, with a cursor to carry on',async()=>{
    const long=Array.from({length:300},(_,i)=>row(i,{actorName:i===290?'Yaa':'Ama'}))
    const p=await pageActivity(mockReader(long),{who:'Yaa'},null,{batch:100,maxScan:200})
    expect(p.rows).toEqual([])
    expect(decodeCursor(p.next!)).toEqual({at:long[199].createdAt,id:long[199].id})
    const q=await pageActivity(mockReader(long),{who:'Yaa'},p.next,{batch:100,maxScan:200})
    expect(q.rows.map(r=>r.target)).toEqual(['T290'])
    expect(q.next).toBeNull()
  })
  it('an empty log is one empty page',async()=>{
    expect(await pageActivity(mockReader([]),{},null)).toEqual({rows:[],next:null})
  })
  it('a cursor it did not write is refused',async()=>{
    await expect(pageActivity(mockReader(log),{},'nonsense')).rejects.toThrow('bad cursor')
  })
})

describe('cursor text',()=>{
  it('round-trips, including the time-only form',()=>{
    expect(decodeCursor(encodeCursor({at:'2026-12-14T12:00:00.000Z',id:'42'}))).toEqual({at:'2026-12-14T12:00:00.000Z',id:'42'})
    expect(decodeCursor(encodeCursor({at:'2026-12-14T12:00:00.000Z',id:null}))).toEqual({at:'2026-12-14T12:00:00.000Z',id:null})
  })
  it('refuses anything else',()=>{
    for(const s of ['','|1','x|1','2026-12-14T12:00:00Z|1;drop','2026-12-14T12:00:00Z|'+'a'.repeat(65)])expect(decodeCursor(s)).toBeNull()
  })
})
