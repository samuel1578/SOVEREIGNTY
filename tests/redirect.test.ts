import {describe,expect,it} from 'vitest'
import {NextRequest} from 'next/server'
import {safeNext} from '@/lib/redirect'
import {GET as callback} from '@/app/auth/callback/route'
import {GET as confirm} from '@/app/auth/confirm/route'

// SECURITY-REVIEW.md F-07
const evil=['//evil.com','/\\evil.com','/a/..//evil.com','/.//evil.com','/%2e//evil.com','/..//evil.com/x','/a/%2e%2e//evil.com','%2F%2Fevil.com','/%2Fevil.com','/%5Cevil.com','/%5cevil.com','/a/../%5Cevil.com','https://evil.com','http:evil.com','javascript:alert(1)','\\\\evil.com','///evil.com','/\t/evil.com','/\n//evil.com',' //evil.com','']
const good=['/courses/tier-1','/courses/tier-1?x=1&y=/a#top','/account/library?next=//evil.com','/listen?category=a%2Fb','/']
describe('safeNext', ()=>{
  it.each(evil)('refuses %j', v=>{expect(safeNext(v)).toBe('/account/library');expect(safeNext(v,'/admin')).toBe('/admin')})
  it.each(good)('keeps %j', v=>expect(safeNext(v)).toBe(v))
  it('normalises dot segments that stay on the site', ()=>expect(safeNext('/a/../courses?x=1')).toBe('/courses?x=1'))
  it('whatever it returns resolves to the site', ()=>{for(const v of [...evil,...good])expect(new URL(safeNext(v),'https://site.test').origin).toBe('https://site.test')})
  it('refuses values that are not text', ()=>{for(const v of [null,undefined,5,{},['/x']])expect(safeNext(v as string)).toBe('/account/library')})
})
describe.each([['callback',callback],['confirm',confirm]] as const)('/auth/%s', (_,GET)=>{
  const go=(v:string)=>GET(new NextRequest('https://site.test/auth/x?next='+encodeURIComponent(v),{headers:{host:'evil.com','x-forwarded-host':'evil.com'}}))
  it.each(evil)('never leaves the site for %j', async v=>{
    const to=(await go(v)).headers.get('location')!
    expect(new URL(to,'https://site.test/auth/x').origin).toBe('https://site.test')
    expect(to).toBe('/account/library')
  })
  it('follows an internal path', async()=>{const r=await go('/courses/tier-1?x=1');expect(r.status).toBe(307);expect(r.headers.get('location')).toBe('/courses/tier-1?x=1')})
})
