import { describe, expect, it } from 'vitest'
import { ROOM_V2 } from '@/data/roomArt'

/**
 * The 2.0 room's set (src/data/roomArt.ts) has to hold together before a
 * painting is measured into it, and again after: everything inside the
 * picture, every standing place on the floor and out of the furniture, every
 * hit area big enough to find with a finger, ids unique.
 */
const { world, nav, plate } = ROOM_V2
const inside = (x: number, y: number, r: { x: number; y: number; w: number; h: number }): boolean => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h

describe('room-v2 art set', () => {
  it('matches its plate', () => {
    expect([world.width, world.height]).toEqual([plate.w, plate.h])
  })
  it('keeps every hit area inside the picture, with unique ids', () => {
    for (const o of world.objects) {
      expect(o.rect.x, o.id).toBeGreaterThanOrEqual(0)
      expect(o.rect.y, o.id).toBeGreaterThanOrEqual(0)
      expect(o.rect.x + o.rect.w, o.id).toBeLessThanOrEqual(world.width)
      expect(o.rect.y + o.rect.h, o.id).toBeLessThanOrEqual(world.height)
    }
    expect(new Set(world.objects.map((o) => o.id)).size).toBe(world.objects.length)
  })
  it('makes every hit area at least 88 world units on its short side (44 px at half scale)', () => {
    for (const o of world.objects) expect(Math.min(o.rect.w, o.rect.h), o.id).toBeGreaterThanOrEqual(88)
  })
  it('puts every standing place and seat on the floor band', () => {
    for (const p of [...nav.points, ...nav.sits]) {
      expect(p.y, p.id).toBeGreaterThanOrEqual(nav.floor.top)
      expect(p.y, p.id).toBeLessThanOrEqual(nav.floor.bottom)
      expect(p.x, p.id).toBeGreaterThan(0)
      expect(p.x, p.id).toBeLessThan(world.width)
    }
  })
  it('never puts a standing place inside furniture', () => {
    for (const p of [...nav.points, ...nav.sits]) {
      for (const z of world.zones) if (z.blocks) expect(inside(p.x, p.y, z.blocks), `${p.id} in ${z.id}`).toBe(false)
    }
  })
  it('stands every object point in front of its object', () => {
    for (const p of nav.points.filter((q) => q.objectId)) {
      const o = world.objects.find((x) => x.id === p.objectId)
      expect(o, p.id).toBeDefined()
      expect(Math.abs(p.x - (o!.rect.x + o!.rect.w / 2)), p.id).toBeLessThan(260)
    }
  })
  it('keeps the place names the routines look up', () => {
    const ids = new Set(nav.points.map((p) => p.id))
    for (const id of ['pc-front', 'workbench-a', 'workbench-b', 'fridge-front', 'mid-floor', 'tv-left', 'radio-side', 'parcel-side']) expect(ids.has(id), id).toBe(true)
  })
})
