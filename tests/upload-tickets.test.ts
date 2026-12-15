import {beforeEach,describe,expect,it,vi} from 'vitest'
// PLAN.md Sprint 5.8, F-10 — a ticket, not any UUID, authorises an upload: unknown, someone else's, expired and
// already-used keys all get the same plain refusal. The stored object is measured and sniffed before it is kept.
const state = vi.hoisted(() => ({
  claim: {data: [] as unknown, error: null as null | {code: string; message: string}},
  head: null as null | {size: number; etag?: string},
  bytes: null as Uint8Array | null,
  tail: null as Uint8Array | null,
  copyError: false,
  copied: [] as {etag: string; contentType: string}[],
  calls: [] as string[],
  inserted: [] as {table: string; row: Record<string, unknown>}[],
  record: {data: '00000000-0000-4000-8000-0000000000f1' as unknown, error: null as null | {code: string; message: string}},
  recorded: [] as unknown[],
}))
vi.mock('@/lib/supabase/server', () => ({
  userClient: async () => ({
    rpc: async (name: string, args?: unknown) => {
      state.calls.push(`rpc:${name}`)
      if (name === 'record_audio_file') {
        state.recorded.push(args)
        return state.record
      }
      return state.claim
    },
    from: (table: string) => ({
      insert: (row: Record<string, unknown>) => {
        state.calls.push(`insert:${table}`)
        state.inserted.push({table, row})
        return Promise.resolve({data: null, error: null})
      },
    }),
  }),
}))
vi.mock('@/lib/r2', () => ({
  presignPut: (key: string, size: number) => {
    state.calls.push(`presign:${key}:${size}`)
    return `https://r2.example/${key}?X-Amz-Signature=test`
  },
  headObject: async (key: string) => {
    state.calls.push(`head:${key}`)
    // R2 always answers a HEAD with an ETag; a test may set its own.
    return state.head && {etag: '"etag-of-checked-bytes"', ...state.head}
  },
  readHead: async (key: string) => {
    state.calls.push(`read-head:${key}`)
    return state.bytes
  },
  readTail: async (key: string) => {
    state.calls.push(`read-tail:${key}`)
    return state.tail
  },
  copyObject: async (from: string, to: string, verified: {etag: string; contentType: string}) => {
    state.calls.push(`copy:${from}->${to}`)
    state.copied.push(verified)
    if (state.copyError) throw new Error('copy failed')
  },
  deleteObject: async (key: string) => {
    state.calls.push(`delete:${key}`)
  },
}))
import {createTicket, verifyUpload, TICKET_EXPIRED, UPLOAD_GONE} from '@/lib/backend/uploads'
import {UPLOAD_ERRORS} from '@/lib/upload'

const ID = '00000000-0000-4000-d000-000000000001'
const FINAL = `audio/${ID}.mp3`
const STAGING = `uploads/${ID}.mp3`
const ticket = {r2_key: FINAL, original_name: 'one.mp3', declared_mime: 'audio/mpeg', declared_size: 417}
/** A valid MPEG-1 Layer III frame, enough for the sniff and the length probe. */
const frame = () => {
  const b = new Uint8Array(417)
  b.set([0xff, 0xfb, 0x90, 0x00], 0)
  return b
}
beforeEach(() => {
  state.claim = {data: [ticket], error: null}
  state.head = {size: 417}
  state.bytes = frame()
  state.tail = null
  state.copyError = false
  state.copied = []
  state.calls = []
  state.inserted = []
  state.record = {data: '00000000-0000-4000-8000-0000000000f1', error: null}
  state.recorded = []
})

describe('F-10 — only an issued, current, unused ticket of your own works', () => {
  it.each([
    ['never issued', {data: [], error: null}],
    ["issued to someone else", {data: [], error: null}],
    ['expired', {data: null, error: {code: 'RT410', message: 'This upload link has expired or was already used.'}}],
    ['already used', {data: null, error: {code: 'RT410', message: 'This upload link has expired or was already used.'}}],
  ])('%s is refused before R2 is touched', async (_label, answer) => {
    state.claim = answer as typeof state.claim
    await expect(verifyUpload(ID)).rejects.toThrow(TICKET_EXPIRED)
    expect(state.calls).toEqual(['rpc:claim_upload_ticket'])
  })

  it('claims the ticket and moves a verified MP3 from uploads/ to audio/', async () => {
    // 1.6 MB at 128 kbps is about 100 seconds; the probe reads the bitrate from the first frame.
    state.head = {size: 1_600_000}
    const v = await verifyUpload(ID)
    expect(v).toMatchObject({key: ID, r2Key: FINAL, mime: 'audio/mpeg', sizeBytes: 1_600_000})
    expect(v.durationSeconds).toBeGreaterThan(0)
    expect(state.calls).toContain(`copy:${STAGING}->${FINAL}`)
    expect(state.calls).toContain(`delete:${STAGING}`)
    expect(state.calls).not.toContain(`delete:${FINAL}`)
    // An MP3 needs only its head; the MP4 tail is not fetched.
    expect(state.calls.some(c => c.startsWith('read-tail:'))).toBe(false)
  })

  it('D54: records the verified object in the library, after the move, with what was measured', async () => {
    state.head = {size: 1_600_000}
    const v = await verifyUpload(ID)
    expect(v.audioFileId).toBe('00000000-0000-4000-8000-0000000000f1')
    expect(state.calls.indexOf('rpc:record_audio_file')).toBeGreaterThan(state.calls.indexOf(`copy:${STAGING}->${FINAL}`))
    expect(state.recorded).toEqual([{ticket: ID, file_mime: 'audio/mpeg', file_bytes: 1_600_000, seconds: v.durationSeconds}])
  })

  it('D54: if the library row can\u2019t be written, the moved object is deleted (nothing would find it)', async () => {
    state.head = {size: 1_600_000}
    state.record = {data: null, error: {code: 'RT410', message: 'This upload link has expired or was already used. Please upload the file again.'}}
    await expect(verifyUpload(ID)).rejects.toThrow(TICKET_EXPIRED)
    expect(state.calls).toContain(`delete:${FINAL}`)
  })

  it('refuses a missing object and clears the staging key', async () => {
    state.head = null
    await expect(verifyUpload(ID)).rejects.toThrow(UPLOAD_GONE)
    expect(state.calls).toContain(`delete:${STAGING}`)
  })

  it('refuses a file over 300 MB and clears the staging key', async () => {
    state.head = {size: 300 * 1024 * 1024 + 1}
    await expect(verifyUpload(ID)).rejects.toThrow(UPLOAD_ERRORS.size)
    expect(state.calls).toContain(`delete:${STAGING}`)
  })

  it('refuses a file whose bytes are not MP3 or M4A, whatever the browser said', async () => {
    state.bytes = new TextEncoder().encode('%PDF-1.7')
    await expect(verifyUpload(ID)).rejects.toThrow(UPLOAD_ERRORS.type)
    expect(state.calls).toContain(`delete:${STAGING}`)
  })

  it('S-02: copies only the bytes it checked, stored with their sniffed type', async () => {
    state.head = {size: 417, etag: '"abc123"'}
    await verifyUpload(ID)
    // The browser's Content-Type is never kept; a swap after the check fails the copy's If-Match.
    expect(state.copied).toEqual([{etag: '"abc123"', contentType: 'audio/mpeg'}])
  })

  it('clears the staging key when the copy fails', async () => {
    state.copyError = true
    await expect(verifyUpload(ID)).rejects.toThrow('copy failed')
    expect(state.calls).toContain(`delete:${STAGING}`)
  })
})

describe('createTicket', () => {
  it('signs one staging PUT and records the matching final key', async () => {
    const out = await createTicket({name: 'one.mp3', type: 'audio/mpeg', size: 1234})
    const row = state.inserted[0]
    expect(row.table).toBe('upload_tickets')
    expect(out.key).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/)
    // The URL is bound to the declared length; the client sends the File unchanged.
    expect(out.size).toBe(1234)
    expect(state.calls).toContain(`presign:uploads/${out.key}.mp3:1234`)
    expect(row.row).toMatchObject({
      id: out.key,
      upload_key: `uploads/${out.key}.mp3`,
      r2_key: `audio/${out.key}.mp3`,
      original_name: 'one.mp3',
      declared_mime: 'audio/mpeg',
      declared_size: 1234,
    })
    expect(out.uploadUrl).toContain(`uploads/${out.key}.mp3`)
  })

  it('uses .m4a for an M4A declared as audio/x-m4a', async () => {
    const out = await createTicket({name: 'one.m4a', type: 'audio/x-m4a', size: 10})
    expect(state.inserted[0].row).toMatchObject({r2_key: `audio/${out.key}.m4a`})
  })
})
