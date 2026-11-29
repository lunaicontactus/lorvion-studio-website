/**
 * `?roomdebug=1`: the room's data drawn over its painting, in world units —
 * hit areas (pink), furniture blocks (red), the floor band the feet keep to
 * (green), the standing places (blue) and seats (yellow), and what a walker
 * passes behind (purple). For measuring a new painting (docs/ART_PLAN_1124.md):
 * every rect should sit on the thing it names.
 */
import type { WorldLayout } from '@/types/world'
import type { NavGraph } from '@/data/navigation'
import type { Occluder } from '@/data/occlusion'

export function drawRoomDebug(room: HTMLElement, world: WorldLayout, nav: NavGraph, occ: readonly Occluder[]): void {
  room.querySelector('.room-debug')?.remove()
  const r = (x: number, y: number, w: number, h: number, fill: string, stroke: string, label = ''): string =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" stroke="${stroke}" stroke-width="3"/>${label ? `<text x="${x + 6}" y="${y + 22}" font-size="20" font-weight="700" fill="${stroke}">${label}</text>` : ''}`
  const parts = [
    r(0, nav.floor.top, world.width, nav.floor.bottom - nav.floor.top, 'rgba(60,200,120,.14)', '#1f9b5a', `walk ${nav.floor.top}–${nav.floor.bottom}`),
    ...world.zones.filter((z) => z.blocks).map((z) => r(z.blocks!.x, z.blocks!.y, z.blocks!.w, z.blocks!.h, 'rgba(230,60,60,.18)', '#c62828', `block ${z.id}`)),
    ...world.objects.map((o) => r(o.rect.x, o.rect.y, o.rect.w, o.rect.h, 'rgba(255,105,160,.16)', '#d81b60', o.id)),
    ...occ.map((o) => r(o.x, o.y, o.w, o.h, 'rgba(150,90,220,.2)', '#7b1fa2', `front ${o.id} <${o.behindAbove}`)),
    ...nav.points.map((p) => `<circle cx="${p.x}" cy="${p.y}" r="9" fill="#1e63d6"/><text x="${p.x + 12}" y="${p.y - 8}" font-size="18" fill="#1e63d6">${p.id}</text>`),
    ...nav.sits.map((p) => `<circle cx="${p.x}" cy="${p.y}" r="10" fill="#f5b400"/><text x="${p.x + 12}" y="${p.y + 22}" font-size="18" fill="#a07400">${p.id}</text>`),
  ]
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('class', 'room-debug')
  svg.setAttribute('viewBox', `0 0 ${world.width} ${world.height}`)
  svg.setAttribute('aria-hidden', 'true')
  svg.style.cssText = `position:absolute;left:0;top:0;width:${world.width}px;height:${world.height}px;z-index:2000;pointer-events:none;font-family:system-ui`
  svg.innerHTML = parts.join('')
  room.append(svg)
}
