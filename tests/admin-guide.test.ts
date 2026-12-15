import {describe,it,expect,vi,afterEach} from 'vitest'
import {isValidElement} from 'react'
// The owner's admin guide (/guide/[token]): the token gate (404 unless it matches ADMIN_GUIDE_TOKEN, compared in
// constant time), the noindex and no-referrer headers, the content's rules, and the WhatsApp text.
const nav=vi.hoisted(()=>({notFound:vi.fn(()=>{throw new Error('NEXT_NOT_FOUND')})}))
vi.mock('next/navigation',()=>nav)
import {guideAllowed,guideWhatsApp,guideTesting,GUIDE_TOKEN_MIN} from '@/lib/guide/access'
import {STEPS,MODES} from '@/lib/guide/steps'
import {OTP_LENGTH} from '@/lib/config'
import {EMPTY,parseSaved,splitMessages,summaryBlocks,summaryHeader,summaryText,waLink,WA_LIMIT,type Saved} from '@/lib/guide/summary'
import AdminGuide,{metadata,generateStaticParams} from '@/app/guide/[token]/page'
import {readFileSync} from 'node:fs'

const TOKEN='a'.repeat(20)+'B7-_x'.repeat(4)  // 40 URL-safe characters (made up)
afterEach(()=>{vi.unstubAllEnvs();vi.clearAllMocks()})
const open=(token:string)=>AdminGuide({params:Promise.resolve({token})})

describe('admin guide: the token',()=>{
  it('no ADMIN_GUIDE_TOKEN → every token is refused, and the page is a 404',async()=>{
    expect(guideAllowed(TOKEN,{})).toBe(false)
    vi.stubEnv('ADMIN_GUIDE_TOKEN','')
    await expect(open(TOKEN)).rejects.toThrow('NEXT_NOT_FOUND')
    expect(nav.notFound).toHaveBeenCalled()
  })
  it('a token shorter than 32 characters is never accepted, even when it matches',()=>{
    const short='x'.repeat(GUIDE_TOKEN_MIN-1)
    expect(guideAllowed(short,{ADMIN_GUIDE_TOKEN:short})).toBe(false)
  })
  it('a wrong token → 404',async()=>{
    vi.stubEnv('ADMIN_GUIDE_TOKEN',TOKEN)
    for(const t of [TOKEN.slice(0,-1),TOKEN+'x',TOKEN.toUpperCase(),'',' ','__placeholder__'])expect(guideAllowed(t),t).toBe(false)
    await expect(open('nope')).rejects.toThrow('NEXT_NOT_FOUND')
  })
  it('the right token → the page renders; the build placeholder is a 404',async()=>{
    vi.stubEnv('ADMIN_GUIDE_TOKEN',TOKEN)
    expect(guideAllowed(TOKEN)).toBe(true)
    expect(isValidElement(await open(TOKEN))).toBe(true)
    expect(nav.notFound).not.toHaveBeenCalled()
    const [p]=generateStaticParams()
    await expect(open(p.token)).rejects.toThrow('NEXT_NOT_FOUND')
  })
  it('compares in constant time (hashed, timingSafeEqual), never with ===',()=>{
    const src=readFileSync('lib/guide/access.ts','utf8')
    expect(src).toMatch(/timingSafeEqual\(digest\(given\),digest\(want\)\)/)
    expect(src.startsWith("import 'server-only'")).toBe(true)
  })
  it('noindex, nofollow and no-referrer, as meta and as headers',async()=>{
    expect(metadata.robots).toMatchObject({index:false,follow:false})
    expect(metadata.referrer).toBe('no-referrer')
    // @ts-expect-error -- next.config.mjs is plain JS with no type declarations
    const cfg=(await import('../next.config.mjs')).default as {headers:()=>Promise<{source:string;headers:{key:string;value:string}[]}[]>}
    const all=await cfg.headers(),i=all.findIndex(h=>h.source==='/guide/:token')
    expect(i).toBeGreaterThan(all.findIndex(h=>h.source==='/:path*'))  // later entries win for the same key
    expect(all[i].headers).toEqual(expect.arrayContaining([{key:'X-Robots-Tag',value:'noindex, nofollow'},{key:'Referrer-Policy',value:'no-referrer'}]))
  })
  it('is not in the sitemap and not linked from the app',()=>{
    expect(readFileSync('app/sitemap.ts','utf8')).not.toMatch(/guide/)
    expect(readFileSync('components/shell.tsx','utf8')).not.toMatch(/\/guide\//)
  })
  it('WhatsApp number: digits only, otherwise none; testing mode only when exactly true',()=>{
    expect(guideWhatsApp({GUIDE_WHATSAPP_NUMBER:'447700900123'})).toBe('447700900123')
    for(const n of ['+447700900123','07700 900123','abc',''])expect(guideWhatsApp({GUIDE_WHATSAPP_NUMBER:n}),n).toBeUndefined()
    expect(guideTesting({GUIDE_TESTING_MODE:'true'})).toBe(true)
    for(const v of ['false','1','TRUE',undefined])expect(guideTesting({GUIDE_TESTING_MODE:v})).toBe(false)
  })
})

describe('admin guide: the content',()=>{
  const all=JSON.stringify(STEPS)
  it('15 steps in the agreed order, each complete',()=>{
    expect(STEPS.map(s=>s.id)).toEqual(['sign-in','around','profile','text','images','unpublished','courses','lessons','audio','transcripts','tiers','messages','activity','team','next'])
    for(const s of STEPS){
      expect(s.questions.length,s.id).toBeGreaterThanOrEqual(2);expect(s.questions.length,s.id).toBeLessThanOrEqual(3)
      for(const m of MODES)expect(s.tips[m],s.id+m).toBeTruthy()
      expect(s.notes.length,s.id).toBeGreaterThan(0)
    }
  })
  it('every link is one of the site\'s own pages',()=>{
    for(const s of STEPS)for(const t of s.tasks)if(t.href)expect(t.href,t.text).toMatch(/^\/(admin(\/[a-z]+)?|sign-in|contact)$/)
  })
  it('"Best on desktop" on the courses workspace, images, site text and transcripts',()=>{
    expect(STEPS.filter(s=>s.bestOnDesktop).map(s=>s.id).sort()).toEqual(['images','lessons','text','transcripts'])
  })
  it('says the code length from config, and uses the house words',()=>{
    expect(all).toContain(`${OTP_LENGTH} digits`)
    expect(all).not.toMatch(/\bstudents?\b|\bbuy(ing|s)?\b|@|https?:\/\//i)
  })
})

describe('admin guide: answers and the WhatsApp text',()=>{
  const saved:Saved={step:3,mode:'cover',answers:{'sign-in':{result:'worked',notes:{0:'Fast & easy? Yes — 100%',1:'The code'}},profile:{result:'wrong',notes:{}}}}
  it('the summary groups by step and names the testing mode',()=>{
    const t=summaryText(saved,STEPS)
    expect(t).toMatch(/^Admin guide answers\nTested on: Galaxy Fold, folded \(cover screen\)/)
    expect(t).toContain('1. Signing in\nResult: Worked\nQ: Did the email arrive quickly, and was it easy to find?\nA: Fast & easy? Yes — 100%')
    expect(t).toContain('3. My profile\nResult: Something went wrong')
    expect(t).toContain('2. Finding your way around\nResult: Not answered')
  })
  it('the link encodes the text so it survives the URL',()=>{
    const url=waLink('447700900123','A & B? 100% — ok\nnext')
    expect(url).toBe('https://wa.me/447700900123?text=A%20%26%20B%3F%20100%25%20%E2%80%94%20ok%0Anext')
    expect(new URL(url).searchParams.get('text')).toBe('A & B? 100% — ok\nnext')
  })
  it('a short summary is one message; a long one is split into numbered parts that each fit',()=>{
    expect(splitMessages(summaryHeader('cover'),summaryBlocks(saved,STEPS))).toHaveLength(1)
    const long:Saved={...saved,answers:Object.fromEntries(STEPS.map(s=>[s.id,{result:'worked',notes:{0:'Ünïcode 🙂 '.repeat(40),1:'x'.repeat(3000)}}]))}
    const parts=splitMessages(summaryHeader('desktop'),summaryBlocks(long,STEPS))
    expect(parts.length).toBeGreaterThan(2)
    parts.forEach((p,i)=>{
      expect(p.startsWith(`Part ${i+1} of ${parts.length}\nAdmin guide answers`)).toBe(true)
      expect(encodeURIComponent(p).length).toBeLessThanOrEqual(WA_LIMIT)
    })
    const joined=parts.join('')
    for(const s of STEPS.filter(s=>s.questions.length))expect(joined).toContain(s.title)
    expect(joined.match(/x/g)!.length).toBeGreaterThanOrEqual(3000*STEPS.length)
  })
  it('stored data is checked: unknown steps, results and junk are dropped',()=>{
    expect(parseSaved(null,STEPS)).toEqual(EMPTY)
    expect(parseSaved({step:-2,mode:'tv',answers:{evil:{result:'worked'},profile:{result:'maybe',notes:{0:'ok',x:'no',1:5}}}},STEPS))
      .toEqual({step:0,mode:null,answers:{profile:{result:undefined,notes:{0:'ok'}}}})
  })
})
