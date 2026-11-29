// Line-number readers over lib/copy.json (a mirror of docs/content.md, keyed by line number).
// PLAN.md Sprint 1.1: components read copy through the named keys in lib/copy.ts. These readers stay
// only as the source the named keys are mapped from today, and as shims for any remaining callers.
import source from './copy.json'
const lines: Record<string,string> = source
export const line=(n:number)=>(lines[n]||'').trim()
export const text=(n:number)=>line(n).replace(/^.*?\*\*[^*]+:\*\*\s*/, '').replace(/^> /,'').replace(/`/g,'')
export const article=(a:number,b:number)=>Array.from({length:b-a+1},(_,i)=>line(a+i)).filter(Boolean).join('\n\n')
