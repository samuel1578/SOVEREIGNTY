import {z} from 'zod'
import {EDITABLE_PAGES} from '../copy'
// PLAN.md Sprint 5.5b (D39 §6) — the arguments of the site copy actions, parsed at run time (F-01). The per-key rules
// (registry limits, one line, no HTML, safe links, required) are checked after this, in lib/services/copy.ts.
const page=z.enum(EDITABLE_PAGES as [string,...string[]])
const version=z.string().min(1).max(64)
export const copyArgs={
  getDraftCopy:z.tuple([page]),
  saveCopyDraft:z.tuple([z.string().min(1).max(100),z.string().max(50_000).nullable(),version.optional()]),
  publishPage:z.tuple([page]),
  discardPage:z.tuple([page]),
}
