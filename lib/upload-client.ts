import {UPLOAD_ERRORS} from './upload'

// PLAN.md Sprint 5.8 — the browser's half of the presigned PUT. The URL is for one key, one method and one byte
// length only; no credential is involved and no Supabase client exists in the browser (D38). XHR (not fetch)
// because it reports upload progress, which is what the admin screen shows.
export function putFile(url: string, file: File, onProgress: (percent: number) => void, declaredSize = file.size): Promise<void> {
  return new Promise((resolve, reject) => {
    // The server signed `content-length` into the URL. The browser sets it from the File, so a different file must
    // not be sent: R2 would refuse it anyway, and this keeps the message the same as every other stopped upload.
    if (file.size !== declaredSize) {
      reject(new Error(UPLOAD_ERRORS.stopped))
      return
    }
    const xhr = new XMLHttpRequest()
    xhr.open('PUT', url)
    xhr.timeout = 60 * 60 * 1000
    xhr.upload.onprogress = event => {
      if (event.lengthComputable && event.total > 0) onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)))
    }
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve()
      else reject(new Error(UPLOAD_ERRORS.stopped))
    }
    xhr.onerror = () => reject(new Error(UPLOAD_ERRORS.stopped))
    xhr.onabort = () => reject(new Error(UPLOAD_ERRORS.stopped))
    xhr.ontimeout = () => reject(new Error(UPLOAD_ERRORS.stopped))
    xhr.send(file)
  })
}
