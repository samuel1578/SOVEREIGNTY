import {beforeEach,describe,expect,it,vi} from 'vitest'
// D53 — the clean-up side of images with mocks off: a replaced or removed profile photo is revoked (asset marked
// deleted, R2 objects gone); the sweep expires stale uploads and removes what failed uploads left; the cron route is
// a 404 without its secret and checks the bearer token; the upload limits are applied and their messages shown.
type Q={via:string;table?:string;rpc?:string;op:string;patch?:unknown;filters:string[]}
const fake=vi.hoisted(()=>({
  queries:[] as Q[],respond:(()=>({data:null,error:null})) as (q:Q)=>{data:unknown;error:{code:string;message?:string}|null},
  deleted:[] as string[],listed:{} as Record<string,string[]>,failDelete:'' as string,limited:[] as string[],
}))
vi.mock('@/lib/runtime-target',()=>({mocksOn:()=>false,reviewOn:()=>false}))
vi.mock('next/headers',()=>({cookies:async()=>({getAll:()=>[],set:()=>{}}),headers:async()=>new Headers()}))
vi.mock('next/server',async o=>({...await o<object>(),connection:async()=>{}}))
function client(via:string){
  const build=(q:Q)=>{
    const b:Record<string,unknown>={}
    const f=(name:string)=>(...a:unknown[])=>{q.filters.push(`${name}:${a.map(x=>Array.isArray(x)?x.join('|'):String(x)).join(',')}`);return b}
    for(const n of ['eq','is','in','lt','or','limit'])b[n]=f(n)
    b.select=(cols:string)=>{q.filters.push('select:'+cols);return b}
    b.update=(patch:unknown)=>{q.op='update';q.patch=patch;return b}
    b.insert=(row:unknown)=>{q.op='insert';q.patch=row;return b}
    b.maybeSingle=async()=>{fake.queries.push(q);return fake.respond(q)}
    b.single=b.maybeSingle
    b.then=(ok:(v:unknown)=>unknown,no:(e:unknown)=>unknown)=>{fake.queries.push(q);return Promise.resolve(fake.respond(q)).then(ok,no)}
    return b
  }
  return {from:(table:string)=>build({via,table,op:'select',filters:[]}),rpc:(rpc:string,args:unknown)=>build({via,rpc,op:'rpc',patch:args,filters:[]})}
}
vi.mock('@/lib/supabase/server',()=>({SESSION_COOKIE_OPTIONS:{},userClient:async()=>client('user')}))
vi.mock('@/lib/supabase/anon',()=>({anonClient:()=>client('anon')}))
vi.mock('@/lib/supabase/service',()=>({serviceClient:()=>client('service')}))
vi.mock('@/lib/r2',()=>({
  presignImagePut:()=>'https://r2.example/put',
  deleteObject:async(key:string)=>{if(fake.failDelete&&key.includes(fake.failDelete))throw new Error('R2 DELETE 500');fake.deleted.push(key)},
  deleteImagePrefix:async(prefix:string)=>{const keys=fake.listed[prefix]??[];for(const k of keys)fake.deleted.push(k);return keys.length},
}))
vi.mock('@/lib/rate-limit',async o=>({...await o<object>(),limit:async(name:string,parts:string[])=>{fake.limited.push(`${name}:${parts.join('|')}`)}}))
import {runWith} from '@/lib/services/store'
import * as onboarding from '@/lib/services/onboarding'
import * as media from '@/lib/services/media'
import {sweepImageUploads} from '@/lib/backend/image-sweep'
import {POST} from '@/app/api/cron/images-sweep/route'
import type {Role} from '@/lib/types'

const OLD='22222222-2222-4222-8222-222222222222'
const UID='00000000-0000-4000-a000-000000000003'
function as<T>(r:Role,fn:()=>Promise<T>):Promise<T>{
  const member={id:r==='member'?UID:'00000000-0000-4000-a000-000000000001',name:r,email:r+'@example.org',role:r,joinedAt:'2026-12-01'}
  return runWith({cookies:{},mockError:false,writes:[],actor:{member,staffSessionFresh:true}},fn)
}
beforeEach(()=>{fake.queries=[];fake.deleted=[];fake.listed={};fake.failDelete='';fake.limited=[];fake.respond=()=>({data:null,error:null});vi.spyOn(console,'error').mockImplementation(()=>{})})

describe('profile photo revocation',()=>{
  it('removing the photo clears the profile, then marks the old asset deleted and deletes its objects',async()=>{
    fake.respond=q=>q.table==='profiles'&&q.op==='select'?{data:{avatar_url:`/img/a/${OLD}/320.webp`},error:null}
      :q.table==='media_assets'&&q.op==='update'&&(q.patch as Record<string,unknown>).deleted_at?{data:[{variants:[{width:320,bytes:9}]}],error:null}
      :{data:null,error:null}
    expect(await as('member',()=>onboarding.updateAvatar(null))).toEqual({ok:true,data:null})
    const ops=fake.queries.map(q=>`${q.via}:${q.table}:${q.op}`)
    expect(ops).toEqual(['user:profiles:select','user:profiles:update','service:media_assets:update','service:media_assets:update'])
    // Only the member's own avatar row, and only if not already deleted.
    expect(fake.queries[2].filters).toEqual(expect.arrayContaining([`eq:id,${OLD}`,'eq:purpose,avatar',`eq:created_by,${UID}`,'is:deleted_at,null']))
    expect(fake.deleted).toEqual([`avatars/${OLD}/320.webp`])
    expect(fake.queries[3].patch).toHaveProperty('cleaned_at')
  })
  it('a site image or another address in the profile is never revoked',async()=>{
    fake.respond=q=>q.table==='profiles'&&q.op==='select'?{data:{avatar_url:`/img/${OLD}/320.webp`},error:null}:{data:null,error:null}
    expect((await as('member',()=>onboarding.updateAvatar(null))).ok).toBe(true)
    expect(fake.queries.some(q=>q.table==='media_assets')).toBe(false)
    expect(fake.deleted).toEqual([])
  })
  it('a failed R2 delete leaves cleaned_at unset for the sweep, and the change still succeeds',async()=>{
    fake.failDelete='avatars/'
    fake.respond=q=>q.table==='profiles'&&q.op==='select'?{data:{avatar_url:`/img/a/${OLD}/320.webp`},error:null}
      :q.table==='media_assets'&&q.op==='update'?{data:[{variants:[{width:320}]}],error:null}:{data:null,error:null}
    expect((await as('member',()=>onboarding.updateAvatar(null))).ok).toBe(true)
    expect(fake.queries.filter(q=>q.table==='media_assets')).toHaveLength(1)
  })
})

describe('sweepImageUploads',()=>{
  const NOW=new Date('2026-12-14T12:00:00.000Z')
  it('expires stale pending and stuck processing rows, then cleans failed uploads and removed photos',async()=>{
    fake.listed={'variants/f1/':['variants/f1/640.webp'],'avatars/f2/':['avatars/f2/320.webp']}
    fake.respond=q=>{
      if(q.op!=='select')return {data:null,error:null}
      if(q.filters.includes('eq:status,pending'))return {data:[{id:'p1'},{id:'p2'}],error:null}
      if(q.filters.includes('eq:status,processing'))return {data:[{id:'s1'}],error:null}
      return {data:[{id:'f1'},{id:'f2'}],error:null}
    }
    expect(await sweepImageUploads(50,NOW)).toEqual({expired:2,stuck:1,cleaned:2,failed:0})
    const selects=fake.queries.filter(q=>q.op==='select')
    expect(selects[0].filters).toEqual(expect.arrayContaining(['eq:status,pending',`lt:expires_at,${NOW.toISOString()}`,'limit:50']))
    expect(selects[1].filters).toEqual(expect.arrayContaining(['eq:status,processing','lt:claimed_at,2026-12-14T11:45:00.000Z']))
    expect(selects[2].filters).toEqual(expect.arrayContaining(['is:cleaned_at,null','or:status.eq.failed,and(purpose.eq.avatar,deleted_at.not.is.null)']))
    const updates=fake.queries.filter(q=>q.op==='update')
    // A row that changed state meanwhile is left alone.
    expect(updates[0].filters).toEqual(['in:id,p1|p2','eq:status,pending'])
    expect(updates[1].filters).toEqual(['in:id,s1','eq:status,processing'])
    expect(fake.deleted).toEqual(['originals/f1','variants/f1/640.webp','originals/f2','avatars/f2/320.webp'])
    expect(updates.slice(2).map(u=>u.filters)).toEqual([['eq:id,f1'],['eq:id,f2']])
    expect(fake.queries.every(q=>q.via==='service')).toBe(true)
  })
  it('a row whose objects could not be deleted is counted as failed and keeps cleaned_at null',async()=>{
    fake.failDelete='originals/f1'
    fake.respond=q=>q.op==='select'&&!q.filters.some(f=>f.startsWith('eq:status'))?{data:[{id:'f1'},{id:'f2'}],error:null}:{data:[],error:null}
    expect(await sweepImageUploads(50,NOW)).toEqual({expired:0,stuck:0,cleaned:1,failed:1})
    expect(fake.queries.filter(q=>q.op==='update').map(u=>u.filters)).toEqual([['eq:id,f2']])
  })
  it('does nothing when nothing is stale (idempotent)',async()=>{
    fake.respond=()=>({data:[],error:null})
    expect(await sweepImageUploads(50,NOW)).toEqual({expired:0,stuck:0,cleaned:0,failed:0})
    expect(fake.queries.filter(q=>q.op==='update')).toEqual([])
  })
})

describe('POST /api/cron/images-sweep',()=>{
  const call=(auth?:string)=>POST(new Request('https://x/api/cron/images-sweep',{method:'POST',headers:auth?{authorization:auth}:{}}))
  it('is a 404 without CRON_SECRET',async()=>{
    vi.stubEnv('CRON_SECRET','')
    const r=await call('Bearer anything')
    expect(r.status).toBe(404)
    expect(r.headers.get('cache-control')).toBe('no-store')
    vi.unstubAllEnvs()
  })
  it('is a 404 when CRON_SECRET is only whitespace, even with that same token',async()=>{
    vi.stubEnv('CRON_SECRET','   ')
    expect((await call('Bearer    ')).status).toBe(404)
    expect(fake.queries).toEqual([])
    vi.unstubAllEnvs()
  })
  it('refuses a missing or wrong token, and returns the counts for the right one',async()=>{
    vi.stubEnv('CRON_SECRET','a-long-made-up-cron-secret-123')
    fake.respond=()=>({data:[],error:null})
    for(const a of [undefined,'Bearer wrong','Basic a-long-made-up-cron-secret-123','a-long-made-up-cron-secret-123'])expect((await call(a)).status).toBe(401)
    expect(fake.queries).toEqual([])
    const r=await call('Bearer a-long-made-up-cron-secret-123')
    expect(r.status).toBe(200)
    expect(r.headers.get('cache-control')).toBe('no-store')
    expect(await r.json()).toEqual({expired:0,stuck:0,cleaned:0,failed:0})
    vi.unstubAllEnvs()
  })
})

describe('upload limits',()=>{
  it('staff tickets count against imageUpload per user; profile photo finalises against one site-wide budget',async()=>{
    fake.respond=q=>q.op==='insert'?{data:{id:OLD},error:null}:{data:null,error:null}
    expect((await as('owner',()=>media.requestImageUpload({slotKey:'page.about',name:'a.jpg',type:'image/jpeg',size:10}))).ok).toBe(true)
    fake.respond=()=>({data:null,error:{code:'RT410',message:'x'}})
    await as('member',()=>onboarding.finaliseAvatarUpload(OLD))
    expect(fake.limited).toEqual(['imageUpload:00000000-0000-4000-a000-000000000001','avatarFinaliseSite:site'])
  })
  it('the database caps (trg_10_limit: 5 open for everyone, 20 an hour for members, 60 for staff) are shown in plain words',async()=>{
    for(const message of ['Too many uploads are still in progress. Wait for them to finish, then try again.','Too many uploads in the last hour. Please try again later.']){
      fake.respond=()=>({data:null,error:{code:'P0001',message}})
      expect(await as('member',()=>onboarding.requestAvatarUpload({name:'a.jpg',type:'image/jpeg',size:10}))).toMatchObject({ok:false,error:message})
      // Staff reach the same trigger through a site image ticket (their cap is 60 an hour, not 20; same words).
      expect(await as('owner',()=>media.requestImageUpload({slotKey:'page.about',name:'a.jpg',type:'image/jpeg',size:10}))).toMatchObject({ok:false,error:message})
    }
    // Any other P0001 is not shown: it is logged with a reference.
    fake.respond=()=>({data:null,error:{code:'P0001',message:'select * from secrets'}})
    const r=await as('member',()=>onboarding.requestAvatarUpload({name:'a.jpg',type:'image/jpeg',size:10}))
    expect(r.ok).toBe(false)
    if(!r.ok)expect(r.error).not.toContain('secrets')
  })
})
