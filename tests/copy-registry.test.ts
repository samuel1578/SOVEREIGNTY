// PLAN.md Sprint 5.5b step 2 (D39) — the copy registry: every key says where it lives and how it may be edited,
// every value fits its limit, and no link address is built from a label.
import {describe,it,expect} from 'vitest'
import {readFileSync,readdirSync,statSync} from 'node:fs'
import {join} from 'node:path'
import {COPY,COPY_PAGES,COPY_KEY_PATTERN,copyKeys,copyEntry,editableKeys} from '@/lib/copy'
import {navLinks,memberLinks,legalLinks,LEGAL_SLUGS,legalTitle} from '@/lib/editorial'
import {TOPICS} from '@/lib/contact'

describe('copy registry',()=>{
  it('every key has the database key format, a label, a known page, a section and a kind',()=>{
    for(const k of copyKeys){
      const e=copyEntry(k)
      expect(k,k).toMatch(COPY_KEY_PATTERN)
      expect(k.length,k).toBeLessThanOrEqual(100)
      expect(e.label.trim(),k).not.toBe('')
      expect(COPY_PAGES,k).toContain(e.page)
      expect(e.section.trim(),k).not.toBe('')
      expect(['text','longtext','markdown','seo'],k).toContain(e.kind)
    }
  })
  it('every default fits its maximum length, and required keys are not empty',()=>{
    for(const k of copyKeys){
      const e=copyEntry(k)
      expect(e.value.length,k).toBeLessThanOrEqual(e.maxLength)
      if(e.required)expect(e.value.trim(),k).not.toBe('')
    }
  })
  it('one-line kinds hold one line',()=>{
    for(const k of copyKeys){const e=copyEntry(k);if(e.kind==='text'||e.kind==='seo')expect(e.value,k).not.toMatch(/\n/)}
  })
  it('no packed values are left: lists and "**Label** body" lines are split into keys',()=>{
    for(const k of copyKeys){
      const v=copyEntry(k).value
      if(copyEntry(k).kind==='markdown')continue
      expect(v.startsWith('**')||/^\s*[-\d]+[.)]?\s+\*\*/.test(v),k).toBe(false)
    }
    expect(Object.keys(COPY)).not.toContain('contact.topics')
    expect(Object.keys(COPY)).not.toContain('admin.messages.tabs')
  })
  it('admin, error and database-checked text is not editable; page text is',()=>{
    for(const k of copyKeys){
      if(k.startsWith('admin.')||k.startsWith('error.')||/^contact\.(error|topic)\./.test(k))expect(copyEntry(k).editable,k).toBe(false)
    }
    expect(editableKeys('home')).toContain('home.welcome')
    expect(editableKeys('privacy')).toContain('legal.privacy')
    expect(editableKeys('admin')).toEqual([])
  })
  it('the contact topics are the four values the database accepts (0002)',()=>{
    expect(TOPICS).toEqual(['General question','Feedback on the site or content','Help with a purchase or my account','Coaching'])
  })
  it('courses steps and FAQ split into title and text with nothing lost',()=>{
    for(const n of [1,2,3] as const){
      expect(copyEntry(`courses.step.${n}.label`).value).not.toBe('')
      expect(copyEntry(`courses.step.${n}.body`).value).not.toBe('')
      expect(copyEntry(`courses.step.${n}.label`).value).not.toContain('*')
    }
    for(const n of [1,2,3,4,5,6] as const){
      expect(copyEntry(`courses.faq.${n}.question`).value).toMatch(/\?$/)
      expect(copyEntry(`courses.faq.${n}.answer`).value).not.toBe('')
    }
  })
})

describe('links',()=>{
  it('every link address is a fixed slug path, whatever its label says',()=>{
    for(const l of [...navLinks,...memberLinks,...legalLinks]){
      expect(l.href).toMatch(/^\/[a-z-]+(\/[a-z-]+)?$/)
      expect(copyKeys).toContain(l.label)
    }
    expect(navLinks.map(l=>l.href)).toEqual(['/philosophy','/listen','/courses','/coaching','/about','/contact'])
    expect(legalLinks.map(l=>l.href)).toEqual(LEGAL_SLUGS.map(s=>'/'+s))
    expect(memberLinks.map(l=>l.href)).toEqual(['/sign-in','/account/library','/account'])
    expect(legalTitle('privacy')).toBe('Privacy Policy')
  })
  it('no component builds an href from a label (toLowerCase on link text)',()=>{
    const files:string[]=[]
    const walk=(d:string)=>{for(const f of readdirSync(d)){const p=join(d,f);if(statSync(p).isDirectory())walk(p);else if(/\.tsx?$/.test(f))files.push(p)}}
    walk('components');walk('app')
    const bad=files.filter(f=>/href=\{?['"`]?\/?['"`]?\s*\+\s*\w+\.toLowerCase\(\)|'\/'\s*\+\s*\w+\.toLowerCase\(\)/.test(readFileSync(f,'utf8')))
    expect(bad).toEqual([])
  })
})

describe('migration 0006 agrees with the registry',()=>{
  const sql=readFileSync('supabase/migrations/0006_site_copy.sql','utf8')
  it('the database page list is COPY_PAGES without admin, in both places it is checked',()=>{
    const lists=[...sql.matchAll(/in \(((?:'[a-z-]+',?\s*)+)\)/g)].map(m=>[...m[1].matchAll(/'([a-z-]+)'/g)].map(x=>x[1]).sort())
    const want=COPY_PAGES.filter(p=>p!=='admin').sort()
    expect(lists.length).toBe(2)
    for(const l of lists)expect(l).toEqual(want)
    for(const k of editableKeys())expect(copyEntry(k).page,k).not.toBe('admin')
  })
  it('the database key format is the registry key format',()=>{
    expect(sql).toContain(`key ~ '${COPY_KEY_PATTERN.source}'`)
    for(const k of copyKeys)expect(k.length,k).toBeLessThanOrEqual(100)
    for(const k of copyKeys)expect(copyEntry(k).maxLength,k).toBeLessThanOrEqual(50_000)
  })
})
