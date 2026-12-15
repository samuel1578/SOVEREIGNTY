import {describe,it,expect} from 'vitest'
import {isValidElement} from 'react'
import {readFileSync} from 'node:fs'
// The owner's admin guide (/guide): public but noindex and not in the sitemap, its fixed settings, the content's
// rules, and the WhatsApp text.
import {STEPS,MODES} from '@/lib/guide/steps'
import {OTP_LENGTH} from '@/lib/config'
import {AUTH_OTP_LENGTH,GUIDE_TESTING_MODE,GUIDE_WHATSAPP_NUMBER} from '@/lib/guide/config'
import {EMPTY,parseSaved,splitMessages,summaryBlocks,summaryHeader,summaryText,waLink,WA_LIMIT,type Saved} from '@/lib/guide/summary'
import AdminGuide,{metadata} from '@/app/guide/page'

describe('admin guide: the page',()=>{
  it('renders for anyone, with no token',()=>{
    expect(isValidElement(AdminGuide())).toBe(true)
  })
  it('noindex, nofollow as meta and as a header',async()=>{
    expect(metadata.robots).toMatchObject({index:false,follow:false})
    // @ts-expect-error -- next.config.mjs is plain JS with no type declarations
    const cfg=(await import('../next.config.mjs')).default as {headers:()=>Promise<{source:string;headers:{key:string;value:string}[]}[]>}
    const g=(await cfg.headers()).find(h=>h.source==='/guide')
    expect(g?.headers).toEqual(expect.arrayContaining([{key:'X-Robots-Tag',value:'noindex, nofollow'}]))
  })
  it('is not in the sitemap',()=>{
    expect(readFileSync('app/sitemap.ts','utf8')).not.toMatch(/guide/)
  })
  it('fixed settings: testing on, a digits-only WhatsApp number, a 6-digit sign-in code',()=>{
    expect(GUIDE_TESTING_MODE).toBe(true)
    expect(GUIDE_WHATSAPP_NUMBER).toMatch(/^\d{7,15}$/)
    expect(AUTH_OTP_LENGTH).toBe(6)
    expect(OTP_LENGTH).toBe(AUTH_OTP_LENGTH)
  })
  it('the old env vars are gone',()=>{
    for(const f of ['.env.example','lib/env.ts','lib/config.ts'])expect(readFileSync(f,'utf8'),f).not.toMatch(/NEXT_PUBLIC_AUTH_OTP_LENGTH|ADMIN_GUIDE_TOKEN|GUIDE_WHATSAPP_NUMBER=|GUIDE_TESTING_MODE=/)
  })
})

describe('admin guide: the content',()=>{
  const all=JSON.stringify(STEPS)
  it('18 steps in the agreed order, each complete',()=>{
    expect(STEPS.map(s=>s.id)).toEqual(['sign-in','around','profile','text','images','unpublished','courses','lessons','audio','transcripts','tiers','messages','members','coaching','settings','activity','team','next'])
    for(const s of STEPS){
      expect(s.questions.length,s.id).toBeGreaterThanOrEqual(2);expect(s.questions.length,s.id).toBeLessThanOrEqual(3)
      for(const m of MODES)expect(s.tips[m],s.id+m).toBeTruthy()
      expect(s.notes.length,s.id).toBeGreaterThan(0)
    }
  })
  it('every link is one of the site\'s own pages',()=>{
    for(const s of STEPS)for(const t of s.tasks)if(t.href)expect(t.href,t.text).toMatch(/^\/(admin(\/[a-z]+)?|sign-in|contact|coaching)$/)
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
