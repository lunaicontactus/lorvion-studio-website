/**
 * ARCADE page behaviour (EUNGARAGE 2.0, PART 14): this browser's best score
 * on each card. The cards themselves are prerendered (arcadeHtml).
 */
import { arcadeHtml } from '@/render/pages2'
import { progressFor } from '@/games/scores'
import { L, isEn } from '@/systems/i18n'

export function mountArcade(): (() => void) | undefined {
  const host = document.querySelector<HTMLElement>('[data-arcade]')
  if (!host) return undefined
  // The build writes the cards in Korean; an English visitor gets them redrawn.
  if (!host.hasAttribute('data-prerendered') || isEn) host.innerHTML = arcadeHtml()
  for (const card of host.querySelectorAll<HTMLElement>('[data-arcade-game]')) {
    const p = progressFor(card.dataset['arcadeGame'] ?? '')
    const b = card.querySelector('[data-arcade-best] b')
    if (b && p.plays > 0) b.textContent = `${L(`${p.best}점`, `${p.best}`)}${p.stars > 0 ? ` · ${'★'.repeat(p.stars)}` : ''}`
  }
  return undefined
}
