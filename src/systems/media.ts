/**
 * Pictures for the admin page (12-11): one uploader for photos and for the
 * pictures inside diary entries and notices.
 *
 *  prepare()  a chosen file → a clean picture: decoded in this browser (HEIC
 *             where the browser can open it — Safari on an iPhone or a Mac),
 *             turned upright, at most 2560 px (4096 with "keep full size"),
 *             re-encoded. Re-encoding drops every bit of metadata: camera,
 *             time, and the GPS position never leave this device. PNG stays
 *             PNG (lossless: posters and art are not squeezed); photos become
 *             WebP at 0.9 (JPEG where the browser cannot write WebP).
 *  upload()   registers the picture (the server names the file; the same
 *             bytes twice give back the stored one), sends it to the private
 *             bucket with progress, and confirms it.
 *  syncMedia() makes the public bucket hold exactly the pictures published
 *             posts show (the database decides; see the 20261211 migration).
 *
 * Nothing here holds a secret: the admin's own access token goes in each
 * request, and the server's policies decide.
 */
import { storageApi, BackendError } from '@/systems/backend'

export const UPLOADS = 'eg-uploads'
export const PHOTOS = 'eg-photos'
export const MAX_BYTES = 10 * 1024 * 1024
const ACCEPT = /^image\/(jpeg|png|webp|heic|heif)$/
const HEIC = /\.(heic|heif)$/i

export interface Prepared {
  readonly blob: Blob
  readonly mime: 'image/jpeg' | 'image/png' | 'image/webp'
  readonly width: number
  readonly height: number
  readonly sha256: string
  readonly name: string
}

export interface Stored {
  readonly id: string
  readonly path: string
  readonly existing: boolean
}

export type Call = <T>(fn: string, args?: Record<string, unknown>) => Promise<T>

export class PictureError extends Error {}

/** Why a file cannot be used, in the owner's words; null when it can. */
export function refuse(file: File): string | null {
  if (!ACCEPT.test(file.type) && !HEIC.test(file.name)) return `${file.name}: JPG · PNG · WebP · HEIC 사진만 올릴 수 있어요.`
  if (file.size > 40 * 1024 * 1024) return `${file.name}: 너무 커요 (40MB 넘음).`
  return null
}

async function decode(file: File): Promise<ImageBitmap | HTMLImageElement> {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    // Older Safari: an <img> decodes HEIC and turns it upright by itself.
    const url = URL.createObjectURL(file)
    try {
      const img = new Image()
      img.decoding = 'async'
      img.src = url
      await img.decode()
      return img
    } catch {
      throw new PictureError(HEIC.test(file.name) || /hei[cf]/.test(file.type)
        ? `${file.name}: 이 브라우저는 HEIC 사진을 열 수 없어요. iPhone Safari 에서 올리거나, JPG 로 바꿔서 올려 주세요.`
        : `${file.name}: 사진을 열 수 없어요. 파일이 깨졌을 수 있어요.`)
    } finally {
      URL.revokeObjectURL(url)
    }
  }
}

const toBlob = (c: HTMLCanvasElement, type: string, q?: number): Promise<Blob | null> => new Promise((r) => c.toBlob(r, type, q))

/**
 * A JPEG with only what drawing it needs: every APP1–APP15 block (Exif, XMP,
 * Photoshop, ICC…) and comment removed. Safari's own encoder writes a small
 * Exif and a Photoshop block into a canvas JPEG (12-11 WebKit check); they
 * hold no camera or place, but nothing of the kind leaves this device.
 */
export function stripJpeg(b: Uint8Array): Uint8Array {
  if (b[0] !== 0xff || b[1] !== 0xd8) return b
  const keep: Uint8Array[] = [b.subarray(0, 2)]
  let i = 2
  while (i + 4 <= b.length && b[i] === 0xff) {
    const m = b[i + 1]!
    if (m === 0xda) break // start of scan: the rest is picture data
    const len = (b[i + 2]! << 8) | b[i + 3]!
    if (len < 2 || i + 2 + len > b.length) return b // not a JPEG this reads: leave it whole
    const drop = (m >= 0xe1 && m <= 0xef) || m === 0xfe
    if (!drop) keep.push(b.subarray(i, i + 2 + len))
    i += 2 + len
  }
  keep.push(b.subarray(i))
  const out = new Uint8Array(keep.reduce((n, k) => n + k.length, 0))
  let at = 0
  for (const k of keep) { out.set(k, at); at += k.length }
  return out
}

async function hex(blob: Blob): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, '0')).join('')
}

export async function prepare(file: File, opts: { full?: boolean } = {}): Promise<Prepared> {
  const why = refuse(file)
  if (why) throw new PictureError(why)
  const src = await decode(file)
  const w0 = 'naturalWidth' in src ? src.naturalWidth : src.width
  const h0 = 'naturalHeight' in src ? src.naturalHeight : src.height
  if (!w0 || !h0) throw new PictureError(`${file.name}: 사진 크기를 읽을 수 없어요.`)
  const limit = opts.full ? 4096 : 2560
  const k = Math.min(1, limit / Math.max(w0, h0))
  const width = Math.max(1, Math.round(w0 * k))
  const height = Math.max(1, Math.round(h0 * k))
  const c = document.createElement('canvas')
  c.width = width
  c.height = height
  const g = c.getContext('2d')
  if (!g) throw new PictureError('이 브라우저에서는 사진을 처리할 수 없어요.')
  g.imageSmoothingQuality = 'high'
  g.drawImage(src, 0, 0, width, height)
  if ('close' in src) src.close()
  let blob: Blob | null = null
  let mime: Prepared['mime'] = 'image/webp'
  if (file.type === 'image/png') {
    blob = await toBlob(c, 'image/png')
    mime = 'image/png'
    if (blob && blob.size > MAX_BYTES) blob = null
  }
  if (!blob) {
    blob = await toBlob(c, 'image/webp', 0.9)
    mime = 'image/webp'
    // Safari before 17 writes PNG when asked for WebP.
    if (!blob || blob.type !== 'image/webp') {
      blob = await toBlob(c, 'image/jpeg', 0.9)
      mime = 'image/jpeg'
    }
  }
  if (!blob) throw new PictureError(`${file.name}: 사진을 저장할 수 없어요.`)
  if (mime === 'image/jpeg') blob = new Blob([stripJpeg(new Uint8Array(await blob.arrayBuffer())) as Uint8Array<ArrayBuffer>], { type: 'image/jpeg' })
  if (blob.size > MAX_BYTES) throw new PictureError(`${file.name}: 줄여도 10MB 가 넘어요.`)
  return { blob, mime, width, height, sha256: await hex(blob), name: file.name.slice(0, 200) }
}

const objectUrl = (bucket: string, path: string): string => `${storageApi.base}/object/${bucket}/${path.split('/').map(encodeURIComponent).join('/')}`

/** Send bytes, with progress (fetch has none for uploads). Overwrites a half-finished earlier try. */
function put(bucket: string, path: string, blob: Blob, token: string, onProgress?: (f: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest()
    x.open('POST', objectUrl(bucket, path))
    x.setRequestHeader('Authorization', `Bearer ${token}`)
    x.setRequestHeader('apikey', storageApi.key)
    x.setRequestHeader('Content-Type', blob.type)
    x.setRequestHeader('x-upsert', 'true')
    x.setRequestHeader('cache-control', '31536000')
    x.upload.onprogress = (e) => { if (e.lengthComputable) onProgress?.(e.loaded / e.total) }
    x.onload = () => {
      if (x.status >= 200 && x.status < 300) return resolve()
      reject(new BackendError(`upload ${x.status}: ${x.responseText.slice(0, 200)}`, x.status === 401 ? 'PGRST301' : String(x.status), x.status))
    }
    x.onerror = () => reject(new BackendError('upload failed', 'offline', 0))
    x.send(blob)
  })
}

export async function upload(p: Prepared, call: Call, token: string, onProgress?: (f: number) => void): Promise<Stored> {
  const [row] = await call<{ id: string; path: string; state: string; existing: boolean }[]>('admin_media_begin', {
    p_sha256: p.sha256, p_mime: p.mime, p_bytes: p.blob.size, p_width: p.width, p_height: p.height, p_name: p.name,
  })
  if (!row) throw new PictureError('서버가 사진 자리를 만들지 못했어요.')
  if (row.existing && row.state === 'ready') {
    onProgress?.(1)
    return { id: row.id, path: row.path, existing: true }
  }
  await put(UPLOADS, row.path, p.blob, token, onProgress)
  await call('admin_media_ready', { p_id: row.id })
  return { id: row.id, path: row.path, existing: row.existing }
}

async function storageFetch(url: string, token: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(url, { ...init, headers: { ...(init.headers ?? {}), Authorization: `Bearer ${token}`, apikey: storageApi.key } })
  if (res.status === 401) throw new BackendError('signed out', 'PGRST301', 401)
  return res
}

/** A private picture for the admin's own eyes: fetched with the token, shown from memory. */
const previews = new Map<string, string>()
export async function preview(path: string, token: string): Promise<string> {
  const have = previews.get(path)
  if (have) return have
  const res = await storageFetch(`${storageApi.base}/object/authenticated/${UPLOADS}/${path.split('/').map(encodeURIComponent).join('/')}`, token)
  if (!res.ok) throw new BackendError(`preview ${res.status}`, String(res.status), res.status)
  const url = URL.createObjectURL(await res.blob())
  previews.set(path, url)
  return url
}

export async function removeFiles(bucket: string, paths: readonly string[], token: string): Promise<void> {
  if (!paths.length) return
  const res = await storageFetch(`${storageApi.base}/object/${bucket}`, token, {
    method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prefixes: paths }),
  })
  if (!res.ok) throw new BackendError(`delete ${res.status}`, String(res.status), res.status)
}

async function publish(path: string, token: string): Promise<void> {
  const res = await storageFetch(`${storageApi.base}/object/copy`, token, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ bucketId: UPLOADS, sourceKey: path, destinationBucket: PHOTOS, destinationKey: path }),
  })
  if (res.ok) return
  const text = await res.text()
  // Already there from an earlier try that stopped before it was marked: fine.
  if (/already exists|Duplicate/i.test(text)) return
  throw new BackendError(`copy ${res.status}: ${text.slice(0, 200)}`, String(res.status), res.status)
}

export interface SyncResult { readonly published: number; readonly withdrawn: number; readonly failed: number; readonly stale: number }

/**
 * Bring the public bucket in line with what is published. Safe to run any
 * time and again after a failure: each step is checked by the server.
 */
export async function syncMedia(call: Call, token: string): Promise<SyncResult> {
  const rows = await call<{ id: string; path: string; want_public: boolean; is_public: boolean; state: string; stale: boolean }[]>('admin_media_sync')
  let published = 0
  let withdrawn = 0
  let failed = 0
  for (const r of rows) {
    if (r.state !== 'ready' || r.want_public === r.is_public) continue
    try {
      if (r.want_public) {
        await publish(r.path, token)
        await call('admin_media_mark', { p_id: r.id, p_public: true })
        published++
      } else {
        await removeFiles(PHOTOS, [r.path], token)
        await call('admin_media_mark', { p_id: r.id, p_public: false })
        withdrawn++
      }
    } catch (e) {
      if (e instanceof BackendError && e.code === 'PGRST301') throw e
      failed++
    }
  }
  return { published, withdrawn, failed, stale: rows.filter((r) => r.stale).length }
}

/** Delete a picture for good: only when no post uses it (the server checks first, and again). */
export async function forget(id: string, call: Call, token: string): Promise<void> {
  const path = await call<string>('admin_media_forget', { p_id: id, p_dry_run: true })
  await removeFiles(PHOTOS, [path], token)
  await removeFiles(UPLOADS, [path], token)
  await call('admin_media_forget', { p_id: id })
  const u = previews.get(path)
  if (u) { URL.revokeObjectURL(u); previews.delete(path) }
}
