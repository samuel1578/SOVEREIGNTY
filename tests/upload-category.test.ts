import {beforeEach,describe,expect,it,vi} from 'vitest'
// PLAN.md Sprint 5.8 — confirmUpload uses the category the uploader chose, checked against the database, never
// "the first category" and never an id the browser made up. A refused insert removes the verified object.
const state = vi.hoisted(() => ({
  category: null as string | null,
  equal: '',
  lastSort: 7,
  inserted: null as Record<string, unknown> | null,
  insertError: null as {code: string; message: string} | null,
  deleted: [] as string[],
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
vi.mock('@/lib/supabase/server', () => ({userClient: async () => ({from: (table: string) => builder(table)})}))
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
const upload: VerifiedUpload = {key: ID, r2Key: `audio/${ID}.mp3`, mime: 'audio/mpeg', sizeBytes: 1234, durationSeconds: 60}
beforeEach(() => {
  state.category = null
  state.equal = ''
  state.lastSort = 7
  state.inserted = null
  state.insertError = null
  state.deleted = []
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
      r2_key: upload.r2Key,
      mime: 'audio/mpeg',
      size_bytes: 1234,
      duration_seconds: 60,
      transcript_status: 'none',
      sort_order: 8,
    })
  })
  it('refuses a category that does not exist and removes the verified object', async () => {
    state.category = null
    await expect(addAudioFromUpload(ID, {title: 'One', categoryId: 'cat-made-up', upload}))
      .rejects.toThrow('Choose a category for this audio.')
    expect(state.equal).toBe('cat-made-up')
    expect(state.inserted).toBeNull()
    expect(state.deleted).toEqual([upload.r2Key])
  })
  it('removes the verified object when the database refuses the row', async () => {
    state.category = 'cat-1'
    state.insertError = {code: '42501', message: 'refused'}
    await expect(addAudioFromUpload(ID, {title: 'One', categoryId: 'cat-1', upload})).rejects.toThrow(OWNER_ONLY)
    expect(state.deleted).toEqual([upload.r2Key])
  })
})
