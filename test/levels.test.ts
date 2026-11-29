import { describe, expect, it } from 'vitest'
import { DEFAULT_LEVELS, readLevels, writeLevels } from '@/systems/levels'

const mem = (): Storage => {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), clear: () => m.clear(), key: () => null, length: 0 } as Storage
}

describe('music and effects volume knobs', () => {
  it('starts at full for both', () => {
    expect(readLevels(mem())).toEqual(DEFAULT_LEVELS)
  })
  it('keeps each one on its own: music off leaves effects', () => {
    const s = mem()
    writeLevels({ music: 0, sfx: 0.6 }, s)
    expect(readLevels(s)).toEqual({ music: 0, sfx: 0.6 })
  })
  it('survives junk and out-of-range values', () => {
    const s = mem()
    s.setItem('eungarage:levels', '{"music":5,"sfx":"loud"}')
    expect(readLevels(s)).toEqual({ music: 1, sfx: 1 })
    s.setItem('eungarage:levels', 'not json')
    expect(readLevels(s)).toEqual(DEFAULT_LEVELS)
  })
  it('a storage that throws means the defaults, not an error', () => {
    const bad = { getItem: () => { throw new Error('private') }, setItem: () => { throw new Error('private') } } as unknown as Storage
    expect(readLevels(bad)).toEqual(DEFAULT_LEVELS)
    expect(() => writeLevels({ music: 0.3, sfx: 0.3 }, bad)).not.toThrow()
  })
})
