import { describe, expect, it } from 'vitest'
import { auth } from '@/systems/backend'
import { richHtml, plainText, pictureIds, safeHref } from '@/render/richText'
import { stripJpeg } from '@/systems/media'

// 12-11: the admin CMS — the refresh token from the sign-in link, the post
// markup rendered without ever passing HTML through, and JPEG metadata removal.
describe('admin sign-in link: refresh token', () => {
  it('reads the refresh token next to an access token, nothing otherwise', () => {
    expect(auth.refreshFromLink('#access_token=a.b.c&refresh_token=r1&type=magiclink')).toBe('r1')
    expect(auth.refreshFromLink('#refresh_token=r1')).toBeNull()
    expect(auth.refreshFromLink('#guestbook')).toBeNull()
  })
})

describe('post markup', () => {
  const id = '0f0e0d0c-0b0a-4000-8000-000000000001'
  const media = new Map([[id, { url: 'https://x.supabase.co/storage/v1/object/public/eg-photos/2026/12/a.webp', w: 800, h: 600, alt: null }]])
  it('escapes everything but bold, safe links and pictures', () => {
    const html = richHtml(`<script>alert(1)</script> **굵게** [루나이](/works/lunai.html) [밖](https://example.com/a) [나쁜](javascript:alert(1)) [나쁜2](//evil.example)\n![작업대](media:${id})`, media)
    expect(html).not.toMatch(/<script|href="javascript|href="\/\//)
    expect(html).toContain("[나쁜](javascript:alert(1))")
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
    expect(html).toContain('<strong>굵게</strong>')
    expect(html).toContain('<a href="/works/lunai.html">루나이</a>')
    expect(html).toContain('<a href="https://example.com/a" target="_blank" rel="noopener noreferrer">밖</a>')
    expect(html).toContain('<figure class="rich-fig"><img src="https://x.supabase.co/storage/v1/object/public/eg-photos/2026/12/a.webp" alt="작업대" width="800" height="600"')
    expect(html).toContain('<figcaption>작업대</figcaption>')
  })
  it('leaves out a picture that is not public, and attribute breakouts stay text', () => {
    expect(richHtml(`![x](media:${'f'.repeat(8)}-0000-4000-8000-000000000000)`, media)).toBe('')
    expect(richHtml('[x](/a" onmouseover="x)')).not.toContain('onmouseover="')
    expect(safeHref('/a b')).toBe(false)
    expect(safeHref('https://ok.example/p?q=1')).toBe(true)
  })
  it('plain text and picture ids', () => {
    expect(plainText(`**a** [b](/c)\n![d](media:${id})\ne`)).toBe('a b e')
    expect(pictureIds(`x\n![d](media:${id})`)).toEqual([id])
  })
  it('an old post (plain lines) reads as before: one paragraph a line', () => {
    expect(richHtml('첫 줄\n\n둘째 줄')).toBe('<p>첫 줄</p><p>둘째 줄</p>')
  })
})

describe('JPEG metadata removal', () => {
  const seg = (m: number, body: number[]): number[] => [0xff, m, (body.length + 2) >> 8, (body.length + 2) & 255, ...body]
  const text = (s: string): number[] => [...new TextEncoder().encode(s)]
  it('drops Exif, XMP, Photoshop and comments; keeps JFIF, tables and the picture', () => {
    const jpeg = new Uint8Array([0xff, 0xd8, ...seg(0xe0, text('JFIF\0')), ...seg(0xe1, text('Exif\0\0GPS')), ...seg(0xed, text('Photoshop 3.0')), ...seg(0xfe, text('comment')),
      ...seg(0xdb, [0, 1, 2]), ...seg(0xda, [9]), 1, 2, 3, 0xff, 0xd9])
    const out = new TextDecoder('latin1').decode(stripJpeg(jpeg))
    expect(out).not.toMatch(/Exif|GPS|Photoshop|comment/)
    expect(out).toContain('JFIF')
    expect(Array.from(stripJpeg(jpeg).slice(-5))).toEqual([1, 2, 3, 0xff, 0xd9])
  })
  it('leaves anything that is not a JPEG alone', () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47])
    expect(stripJpeg(png)).toBe(png)
  })
})
