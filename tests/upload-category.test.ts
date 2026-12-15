import {beforeEach,describe,expect,it,vi} from 'vitest'
// PLAN.md Sprint 5.8 — confirmUpload uses the category the uploader chose, checked against the database, never
// "the first category" and never an id the browser made up. D54 — the verified file is already in the library: the new
// track points at it, takes its duration and another item's approved transcript as a draft, and a refused insert keeps it.
const state = vi.hoisted(() => ({
  category: null as string | null,
  equal: '',
  lastSort: 7,
  inserted: null as Record<string, unknown> | null,
  insertError: null as {code: string; message: string} | null,
  deleted: [] as string[],
  approvedText: null as string | null,
}))

type Result = {data: unknown; error: {code?: string; message?: string} | null}
type Builder = {
  select(): Builder
  eq(column: string, value: string): Builder
  order(column: string, options?: {ascending?: boolean}): Builder
  limit(count: number): Builder
  maybeSingle(): Promise<Result>
  insert(row: Record<string, unknown>): Promise<Result>
}
function builder(table: string): Builder {
  const b: Builder = {
    select: () => b,
    eq: (_column, value) => {
      state.equal = value
      return b
    },
    order: () => b,
    limit: () => b,
    maybeSingle: async () => table === 'audio_categories'
      ? {data: state.category && state.equal === state.category ? {id: state.category} : null, error: null}
      : {data: {sort_order: state.lastSort}, error: null},
    insert: async row => {
      state.inserted = row
      return {data: null, error: state.insertError}
    },
  }
  return b
}
/** admin_lessons / admin_audio_tracks: another item using the file, with approved text when `approvedText` is set. */
function rpc(name: string) {
  const b: Record<string, unknown> = {}
  for (const m of ['select', 'eq', 'neq', 'limit']) b[m] = () => b
  b.then = (ok: (v: Result) => unknown) => Promise.resolve({data: name === 'admin_lessons' && state.approvedText ? [{id: 'other', transcript_md: state.approvedText}] : [], error: null}).then(ok)
  return b
}
vi.mock('@/lib/supabase/server', () => ({userClient: async () => ({from: (table: string) => builder(table), rpc})}))
vi.mock('@/lib/r2', () => ({
  presignPut: () => '',
  headObject: async () => null,
  readHead: async () => null,
  readTail: async () => null,
  copyObject: async () => {},
  deleteObject: async (key: string) => {
    state.deleted.push(key)
  },
}))
import {addAudioFromUpload} from '@/lib/backend/content'
import type {VerifiedUpload} from '@/lib/backend/uploads'
import {OWNER_ONLY} from '@/lib/backend/errors'

const ID = '00000000-0000-4000-d000-000000000001'
const upload: VerifiedUpload = {key: ID, r2Key: `audio/${ID}.mp3`, mime: 'audio/mpeg', sizeBytes: 1234, durationSeconds: 60, audioFileId: '00000000-0000-4000-8000-0000000000f1'}
beforeEach(() => {
  state.category = null
  state.equal = ''
  state.lastSort = 7
  state.inserted = null
  state.insertError = null
  state.deleted = []
  state.approvedText = null
})

describe('addAudioFromUpload', () => {
  it('uses the chosen category and the measured file details', async () => {
    state.category = 'cat-2'
    await addAudioFromUpload(ID, {title: 'One', categoryId: 'cat-2', upload})
    expect(state.equal).toBe('cat-2')
    expect(state.inserted).toMatchObject({
      id: ID,
      category_id: 'cat-2',
      slug: ID,
      title: 'One',
      audio_file_id: upload.audioFileId,
      duration_seconds: 60,
      transcript_status: 'none',
      sort_order: 8,
    })
    // The database fills r2_key, mime and size from the file (trg_20_audio_file, 0016); the app never sends them.
    expect(state.inserted).not.toHaveProperty('r2_key')
  })
  it('D54: another item\u2019s approved transcript of the same file becomes the new track\u2019s draft', async () => {
    state.category = 'cat-2'
    state.approvedText = 'The approved words.'
    await addAudioFromUpload(ID, {title: 'One', categoryId: 'cat-2', upload})
    expect(state.inserted).toMatchObject({transcript_draft_md: 'The approved words.', transcript_status: 'draft'})
    expect(state.inserted).not.toHaveProperty('transcript_md')
  })
  it('refuses a category that does not exist and keeps the file in the library', async () => {
    state.category = null
    await expect(addAudioFromUpload(ID, {title: 'One', categoryId: 'cat-made-up', upload}))
      .rejects.toThrow('Choose a category for this audio.')
    expect(state.equal).toBe('cat-made-up')
    expect(state.inserted).toBeNull()
    expect(state.deleted).toEqual([])
  })
  it('keeps the file in the library when the database refuses the row', async () => {
    state.category = 'cat-1'
    state.insertError = {code: '42501', message: 'refused'}
    await expect(addAudioFromUpload(ID, {title: 'One', categoryId: 'cat-1', upload})).rejects.toThrow(OWNER_ONLY)
    expect(state.deleted).toEqual([])
  })
})
