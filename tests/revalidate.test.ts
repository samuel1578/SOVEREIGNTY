// @vitest-environment node
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest'
import {readFileSync} from 'node:fs'
import {createHmac} from 'node:crypto'
const fake=vi.hoisted(()=>({tags:[] as [string,unknown][]}))
vi.mock('next/cache',()=>({revalidateTag:(t:string,p:unknown)=>{fake.tags.push([t,p])},updateTag:()=>{},cacheLife:()=>{},cacheTag:()=>{}}))
import {POST,GET,PUT,DELETE} from '@/app/api/revalidate/route'
import {REVALIDATE_TABLES,TABLES_IN_0013,TABLE_TAGS,MAX_BODY,tagsFor,validSignature,sign} from '@/lib/revalidate'
import {IMAGE_PAGES} from '@/lib/images'
import {COPY_PAGES} from '@/lib/copy'
import {resetRateLimits,LIMITS} from '@/lib/rate-limit'

// Cache invalidation (D50) — POST /api/revalidate, with no network: made-up secret, requests built in memory.
const SECRET='made-up-revalidate-secret-0123456789'
const now=()=>Math.floor(Date.now()/1000)
const signed=(raw:string,secret=SECRET)=>createHmac('sha256',secret).update(raw).digest('hex')
function req(raw:string,{signature=signed(raw),headers={}}:{signature?:string|null;headers?:Record<string,string>}={}){
  const h:Record<string,string>={'content-type':'application/json','x-forwarded-for':'203.0.113.9',...headers}
  if(signature!==null)h['x-rts-signature']=signature
  return new Request('http://localhost/api/revalidate',{method:'POST',headers:h,body:raw})
}
const body=(tables:unknown,ts=now(),extra:Record<string,unknown>={})=>JSON.stringify({tables,ts,...extra})
const tags=()=>fake.tags.map(([t])=>t)

beforeEach(()=>{fake.tags=[];resetRateLimits();process.env.REVALIDATE_SECRET=SECRET})
afterEach(()=>{delete process.env.REVALIDATE_SECRET;vi.restoreAllMocks()})

describe('POST /api/revalidate',()=>{
  it('a valid signed body expires the allowlisted tags once each, with the max profile, and answers 204',async()=>{
    const r=await POST(req(body(['tiers','lessons','audio_tracks','tiers'])))
    expect(r.status).toBe(204)
    expect(fake.tags).toEqual([['catalog','max'],['audio','max']])
  })
  it('site_copy expires every page of copy',async()=>{
    expect((await POST(req(body(['site_copy'])))).status).toBe(204)
    expect(tags()).toEqual(COPY_PAGES.map(p=>'copy:'+p))
  })
  it('every table at once: each distinct tag once',async()=>{
    expect((await POST(req(body([...REVALIDATE_TABLES])))).status).toBe(204)
    expect(tags().sort()).toEqual(['audio','catalog',...COPY_PAGES.map(p=>'copy:'+p),...IMAGE_PAGES.map(p=>'slots:'+p)].sort())
  })
  it.each([
    ['no signature',null],
    ['a malformed signature','zz'],
    ['the signature of another secret',signed(body(['tiers']),'another-made-up-secret-000')],
    ['the signature of another body',signed(body(['lessons']))],
  ])('rejects %s with 401 and expires nothing',async(_,signature)=>{
    expect((await POST(req(body(['tiers']),{signature}))).status).toBe(401)
    expect(fake.tags).toEqual([])
  })
  it.each([['old',-301],['future',301]])('rejects a %s timestamp (more than 300 s off)',async(_,skew)=>{
    expect((await POST(req(body(['tiers'],now()+skew)))).status).toBe(401)
    expect(fake.tags).toEqual([])
  })
  it('accepts a timestamp within 300 s',async()=>{
    expect((await POST(req(body(['tiers'],now()-290)))).status).toBe(204)
  })
  it('rejects a body over 2 KB, by its declared length or by what arrives',async()=>{
    const big=body(['tiers'],now(),{pad:'x'.repeat(MAX_BODY)})
    expect((await POST(req(big,{headers:{'content-length':String(big.length)}}))).status).toBe(413)
    expect((await POST(req(big))).status).toBe(413)
    expect(fake.tags).toEqual([])
  })
  it('rejects more than 20 tables, a wrong shape, extra fields and broken JSON with 400',async()=>{
    for(const raw of [body(Array(21).fill('tiers')),body('tiers'),JSON.stringify({tables:['tiers']}),body(['tiers'],now(),{tags:['catalog']}),'{not json'])
      expect((await POST(req(raw))).status,raw).toBe(400)
    expect(fake.tags).toEqual([])
  })
  it('ignores unknown tables and never takes a tag from the input',async()=>{
    expect((await POST(req(body(['catalog','copy:home','audio','pg_authid','entitlements','lesson_progress','Tiers'])))).status).toBe(204)
    expect(fake.tags).toEqual([])
    expect((await POST(req(body(['__proto__','constructor','toString'])))).status).toBe(204)
    expect(fake.tags).toEqual([])
  })
  it('answers 503 when the secret is not set, before reading anything',async()=>{
    delete process.env.REVALIDATE_SECRET
    expect((await POST(req(body(['tiers'])))).status).toBe(503)
    expect(fake.tags).toEqual([])
  })
  it('is rate limited per client address',async()=>{
    for(let i=0;i<LIMITS.revalidate.max;i++)await POST(req(body([])))
    expect((await POST(req(body(['tiers'])))).status).toBe(429)
    expect((await POST(req(body(['tiers']),{headers:{'x-forwarded-for':'203.0.113.10'}}))).status).toBe(204)
  })
  it('logs table names and the tag count only',async()=>{
    const info=vi.spyOn(console,'info').mockImplementation(()=>{})
    const raw=body(['tiers','not_a_table'])
    await POST(req(raw))
    const out=info.mock.calls.flat().join(' ')
    expect(out).toBe('[rts revalidate] tables=tiers tags=1')
    for(const s of [SECRET,signed(raw),'not_a_table'])expect(out).not.toContain(s)
  })
  it.each([['GET',GET],['PUT',PUT],['DELETE',DELETE]])('%s answers 405 with Allow: POST',async(_,fn)=>{
    const r=await fn()
    expect(r.status).toBe(405)
    expect(r.headers.get('allow')).toBe('POST')
  })
})

describe('lib/revalidate',()=>{
  it('maps every allowlisted table and nothing else',()=>{
    expect(Object.keys(TABLE_TAGS).sort()).toEqual([...REVALIDATE_TABLES].sort())
    expect(tagsFor(['tiers','nope'])).toEqual({tables:['tiers'],tags:['catalog']})
  })
  it('image_slots (D53) expires the slots tag of every image page, and nothing else',()=>{
    const {tables,tags}=tagsFor(['image_slots'])
    expect(tables).toEqual(['image_slots'])
    expect(tags.sort()).toEqual(IMAGE_PAGES.map(p=>'slots:'+p).sort())
    expect(tags).toContain('slots:courses')
    expect(tags).toContain('slots:library')
    expect(tags.some(t=>t.startsWith('copy:'))).toBe(false)
    expect(tags).not.toContain('slots:global')
  })
  it('site_copy and image_slots together expire both kinds, without duplicates',()=>{
    const {tags}=tagsFor(['site_copy','image_slots','image_slots'])
    expect(tags).toContain('copy:global')
    expect(tags).toContain('slots:home')
    expect(new Set(tags).size).toBe(tags.length)
  })
  it('checks a signature in constant time and only as 64 hex characters',()=>{
    const raw=body(['tiers'])
    expect(validSignature(raw,sign(raw,SECRET),SECRET)).toBe(true)
    expect(validSignature(raw,sign(raw,SECRET).toUpperCase(),SECRET)).toBe(true)
    expect(validSignature(raw,sign(raw,SECRET).slice(2),SECRET)).toBe(false)
    expect(validSignature(raw,null,SECRET)).toBe(false)
  })
})

describe('the allowlist, the migration and the dev script agree',()=>{
  const listIn=(file:string,re:RegExp)=>{const m=re.exec(readFileSync(file,'utf8'));expect(m,file).not.toBeNull();return [...m![1].matchAll(/'([a-z_]+)'/g)].map(x=>x[1]).sort()}
  const tables=[...REVALIDATE_TABLES].sort()
  it('0013 puts a trigger on exactly the allowlisted tables but image_slots, and its rollback removes the same',()=>{
    expect(listIn('supabase/migrations/0013_cache_invalidation.sql',/foreach t in array array\[([^\]]+)\]/)).toEqual([...TABLES_IN_0013].sort())
    expect(listIn('supabase/rollback/0013_cache_invalidation.down.sql',/foreach t in array array\[([^\]]+)\]/)).toEqual([...TABLES_IN_0013].sort())
  })
  it('0014 puts the same trigger on image_slots, and its rollback removes it',()=>{
    expect(readFileSync('supabase/migrations/0014_images.sql','utf8')).toMatch(/create trigger trg_95_revalidate after insert or update or delete on public\.image_slots\s+for each statement execute function private\.notify_revalidate\(\)/)
    expect(readFileSync('supabase/rollback/0014_images.down.sql','utf8')).toContain('drop trigger if exists trg_95_revalidate on public.image_slots;')
  })
  it('pnpm cache:refresh lists every allowlisted table',()=>{
    expect(listIn('scripts/cache-refresh.mjs',/const TABLES = \[([^\]]+)\]/)).toEqual(tables)
  })
  it('the migration signs what pg_net sends, revokes execute and is recorded',()=>{
    const sql=readFileSync('supabase/migrations/0013_cache_invalidation.sql','utf8')
    expect(sql).toContain("extensions.hmac(payload::text, secret, 'sha256'), 'hex')")
    expect(sql).toContain('body := payload')
    expect(sql).toContain('timeout_milliseconds := 5000')
    expect(sql).toContain("revoke all on function private.notify_revalidate() from public, anon, authenticated")
    expect(sql).toContain("values ('0013')")
    expect(sql).toMatch(/security definer set search_path = ''/)
  })
})
