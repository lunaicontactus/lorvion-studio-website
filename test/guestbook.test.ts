import { describe, expect, it } from 'vitest'
import { entryHtml } from '@/ui/guestbook'
import { backend, friendly, BackendError } from '@/systems/backend'

/** EUNGARAGE 2.0 PART 13.7: what a visitor writes is never HTML on the page. */
describe('guestbook output', () => {
  const base = { id: 7, sticker: 'star' as const, reply: null, reply_at: null, created_at: '2026-11-19T01:02:03Z' }
  it('escapes the nickname, the message and the reply', () => {
    const html = entryHtml({ ...base, nickname: '<img src=x onerror=alert(1)>', message: '<script>alert(1)</script>"\'&', reply: '<b>hi</b>' })
    expect(html).not.toMatch(/<script|<img src=x|<b>hi/)
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
    expect(html).toContain('&lt;b&gt;hi&lt;/b&gt;')
  })
  it('marks an admin reply as the operator\'s, apart from the note', () => {
    const html = entryHtml({ ...base, nickname: 'a', message: 'b', reply: '고마워요' })
    expect(html).toMatch(/운영자 답글/)
  })
})

describe('the server client', () => {
  it('is off in a build without a configured project, and says so in words', () => {
    expect(backend.configured).toBe(false)
    expect(friendly(new BackendError('x', '53400', 400))).toMatch(/다시/)
    expect(friendly(new Error('network'))).toMatch(/서버/)
  })
})

describe('the admin page output', () => {
  it('escapes notes and star names in the moderation lists', async () => {
    const { gbRowHtml, starRowHtml } = await import('@/ui/admin')
    const gb = gbRowHtml({ id: 1, nickname: '<b>x</b>', message: '<script>1</script>', sticker: 'star', status: 'pending', reply: '<i>r</i>', reports: 0, created_at: '2026-11-19T00:00:00Z' })
    expect(gb).not.toMatch(/<script>|<b>x|<i>r/)
    const st = starRowHtml({ code: 'STAR-ABCDEF', kind: 'event', name: '<img onerror=1>', message: '<svg>', color: 'gold', grade: 1, status: 'approved', is_public: true, reports: 0, created_at: '2026-11-19T00:00:00Z' })
    expect(st).not.toMatch(/<img onerror|<svg>/)
  })
})

describe('the guestbook, 2.0 additions', () => {
  it('escapes this browser\'s own letters and shows their state in words', async () => {
    const { mineHtml } = await import('@/ui/guestbook')
    const base = { id: 3, nickname: '<b>n</b>', message: '<img src=x onerror=1>', sticker: 'star' as const, reply: null, delete_requested: false, created_at: '2026-11-20T00:00:00Z' }
    const pending = mineHtml({ ...base, status: 'pending' })
    expect(pending).not.toMatch(/<img src=x|<b>n/)
    expect(pending).toMatch(/관리자 확인 뒤에 보여요/)
    expect(pending).toMatch(/data-delete-req="3"/)
    const gone = mineHtml({ ...base, status: 'approved', delete_requested: true })
    expect(gone).toMatch(/삭제 요청됨/)
    expect(gone).not.toMatch(/data-delete-req/)
  })
  it('shows the studio reply as Momo\'s bubble, and a delete button instead of report on one\'s own note', () => {
    const html = entryHtml({ id: 9, sticker: 'heart', nickname: 'a', message: 'b', reply: '<i>hi</i>', reply_at: null, created_at: '2026-11-19T01:02:03Z' }, true)
    expect(html).toMatch(/momo_portrait\.webp/)
    expect(html).toMatch(/gb-reply__bubble/)
    expect(html).not.toMatch(/<i>hi/)
    expect(html).toMatch(/data-delete-req="9"/)
    expect(html).not.toMatch(/data-report=/)
  })
})

describe('content fetchers for other pages', () => {
  it('return nothing (never throw) when no server is configured', async () => {
    const c = await import('@/systems/content')
    await expect(c.fetchNotices()).resolves.toEqual([])
    await expect(c.fetchUpdates()).resolves.toEqual([])
    await expect(c.fetchDiaryPosts()).resolves.toEqual([])
    await expect(c.fetchPhotos()).resolves.toEqual([])
    await expect(c.fetchGameOverrides()).resolves.toEqual([])
    await expect(c.fetchCharacterLines()).resolves.toEqual([])
    await expect(c.fetchStatus()).resolves.toBeNull()
    expect(c.pick('한국어', null)).toBe('한국어')
  })
})
