// Plan.md Sprint 5.9a (B3b) �?" manual transcripts. The browser may paste text or upload a `.txt`/`.md` file; the
// server checks the same limits before a draft is stored. Transcripts are Markdown; public rendering sanitises them
// exactly like editorial Markdown (components/editorial.tsx: Article).
export const TRANSCRIPT_MAX_BYTES = 1_000_000
export const TRANSCRIPT_MAX_CHARS = 200_000
export const TRANSCRIPT_EXTENSIONS = ['.txt', '.md'] as const
export const TRANSCRIPT_FILE_HINT = 'Upload a .txt or .md file up to 1 MB (200,000 characters).'

export const TRANSCRIPT_ERRORS = {
  type: 'Choose a .txt or .md file.',
  size: 'That file is larger than 1 MB. Choose a shorter .txt or .md file.',
  empty: 'That file is empty.',
  bytes: "That file isn't valid UTF-8 text.",
  text: "That text isn't valid UTF-8 text.",
  long: 'That transcript is longer than 200,000 characters.',
} as const

/** True for a well-formed JS string: no unpaired surrogate and no NUL. `TextEncoder` would silently replace both. */
function wellFormed(text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i)
    if (code === 0) return false
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = text.charCodeAt(i + 1)
      if (!(next >= 0xdc00 && next <= 0xdfff)) return false
      i++
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      return false
    }
  }
  return true
}

/** The reason a pasted/stored transcript string is refused, or null. */
export function transcriptTextProblem(text: string): string | null {
  if (text.length > TRANSCRIPT_MAX_CHARS) return TRANSCRIPT_ERRORS.long
  if (!wellFormed(text)) return TRANSCRIPT_ERRORS.text
  return null
}

/** The reason a chosen file is refused before it is read, or null. */
export function transcriptFileProblem(file: { name?: string; size?: number }): string | null {
  const name = String(file.name ?? '').toLowerCase()
  if (!TRANSCRIPT_EXTENSIONS.some((ext) => name.endsWith(ext))) return TRANSCRIPT_ERRORS.type
  const size = Number(file.size ?? 0)
  if (size === 0) return TRANSCRIPT_ERRORS.empty
  if (size > TRANSCRIPT_MAX_BYTES) return TRANSCRIPT_ERRORS.size
  return null
}

/** Decodes a file's bytes as strict UTF-8. Invalid bytes are refused, never replaced with U+FFFD. */
export function decodeTranscript(bytes: Uint8Array): { text: string } | { error: string } {
  if (bytes.byteLength === 0) return { error: TRANSCRIPT_ERRORS.empty }
  if (bytes.byteLength > TRANSCRIPT_MAX_BYTES) return { error: TRANSCRIPT_ERRORS.size }
  let text: string
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return { error: TRANSCRIPT_ERRORS.bytes }
  }
  const problem = transcriptTextProblem(text)
  return problem ? { error: problem } : { text }
}
