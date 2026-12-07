import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest'
// PLAN.md Sprint 5.8 — the browser's PUT. The URL's signature binds `content-length`, so the File sent must be the
// one whose size was declared; XHR then supplies Content-Length itself (it is a forbidden header for scripts).
import {putFile} from '@/lib/upload-client'
import {UPLOAD_ERRORS} from '@/lib/upload'

class FakeXHR {
  static sent: {url: string; body: unknown}[] = []
  static status = 200
  url = ''
  status = 200
  timeout = 0
  upload: {onprogress?: (event: {lengthComputable: boolean; loaded: number; total: number}) => void} = {}
  onload: (() => void) | null = null
  onerror: (() => void) | null = null
  onabort: (() => void) | null = null
  ontimeout: (() => void) | null = null
  open(_method: string, url: string) {
    this.url = url
  }
  send(body: unknown) {
    FakeXHR.sent.push({url: this.url, body})
    this.upload.onprogress?.({lengthComputable: true, loaded: 5, total: 10})
    this.status = FakeXHR.status
    queueMicrotask(() => this.onload?.())
  }
}

beforeEach(() => {
  FakeXHR.sent = []
  FakeXHR.status = 200
  vi.stubGlobal('XMLHttpRequest', FakeXHR)
})
afterEach(() => vi.unstubAllGlobals())

describe('putFile', () => {
  it('sends the File unchanged and reports progress', async () => {
    const file = {size: 10, name: 'one.mp3'} as File
    const percents: number[] = []
    await putFile('https://r2.example/uploads/one.mp3?X-Amz-Signature=test', file, p => percents.push(p), 10)
    expect(FakeXHR.sent).toEqual([{url: 'https://r2.example/uploads/one.mp3?X-Amz-Signature=test', body: file}])
    expect(percents).toEqual([50])
  })
  it('refuses a different file before sending anything', async () => {
    const file = {size: 9} as File
    await expect(putFile('https://r2.example/x', file, () => {}, 10)).rejects.toThrow(UPLOAD_ERRORS.stopped)
    expect(FakeXHR.sent).toEqual([])
  })
  it('turns a refused PUT into the stopped message', async () => {
    FakeXHR.status = 403
    await expect(putFile('https://r2.example/x', {size: 10} as File, () => {}, 10)).rejects.toThrow(UPLOAD_ERRORS.stopped)
  })
})
