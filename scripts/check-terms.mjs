import {readdir,readFile} from 'node:fs/promises'

// 1. "student" must not appear anywhere in app, components or lib (content.md §0.1).
async function check(dir){for(const e of await readdir(dir,{withFileTypes:true})){const path=`${dir}/${e.name}`;if(e.isDirectory())await check(path);else if(/student/i.test(await readFile(path,'utf8')))throw Error(`Terminology violation: ${path}`)}}
await Promise.all(['app','components','lib'].map(check))

// 2. C2 — user-facing copy says "purchase", never "buy" / "buying" / "bought".
// Checked: string literals and JSX text in .ts/.tsx files, and lib/copy.json values.
// Skipped: identifiers (buy(), canBuy), comments, and kebab-case tokens such as CSS classes (tier-buy, buy-bar).
const BUY=/(?<![-\w])(buy|buying|bought)(?![-\w])/i
// Legal drafts awaiting the client's approval before their wording changes (PLAN.md Sprint 1.2, open question 3):
// 350 = Privacy "what you've bought", 370 = Refunds "before you buy". Remove each key once she approves the change.
const COPY_ALLOW=new Set(['350','370'])
const problems=[]
const stripComments=src=>src.replace(/\/\*[\s\S]*?\*\//g,'').split(/\r?\n/).map(l=>l.replace(/(^|[^:'"`\\])\/\/.*$/,'$1')).join('\n')
const userText=src=>[
  ...src.matchAll(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g),
  ...src.matchAll(/>([^<>{}]+)</g),
].map(m=>m[1]??m[0])
async function scan(dir){
  for(const e of await readdir(dir,{withFileTypes:true})){
    const path=`${dir}/${e.name}`
    if(e.isDirectory()){await scan(path);continue}
    if(!/\.tsx?$/.test(e.name))continue
    for(const s of userText(stripComments(await readFile(path,'utf8'))))if(BUY.test(s))problems.push(`${path}: ${s.trim().slice(0,100)}`)
  }
}
await Promise.all(['app','components','lib'].map(scan))
const copyJson=JSON.parse(await readFile('lib/copy.json','utf8'))
for(const [k,v] of Object.entries(copyJson))if(!COPY_ALLOW.has(k)&&BUY.test(v))problems.push(`lib/copy.json "${k}": ${v.slice(0,100)}`)
if(problems.length)throw Error('Terminology violation: use "purchase", not "buy"/"bought":\n  '+problems.join('\n  '))
console.log('Terminology check passed.')
