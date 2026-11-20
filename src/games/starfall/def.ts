/**
 * 별똥별 받기 — how the arcade lists it. The game (./game.ts) is fetched when
 * it is opened, to keep the garage's own chunk small (e2e/perf-k.spec.ts).
 */
import { L } from '@/systems/i18n'
import { lazyGame } from '@/games/v2/lazy'

export const STARFALL_GAME = lazyGame({
  id: 'starfall',
  title: L('별똥별 받기', 'Starfall Catch'),
  hint: L('하늘에서 별이 떨어져요! 모모를 움직여 받아요. 분홍 소원별은 50점.', 'Stars are falling! Move Momo to catch them. A pink wish-star is 50 points.'),
  controls: [
    { keys: L('← → / 마우스 끌기', '← → / drag'), touch: L('◀ ▶ 또는 화면 끌기', '◀ ▶ or drag'), does: L('움직이기', 'Move') },
  ],
  who: 'momo',
  skin: 'v2',
  seconds: 60,
  holdKeys: [],
  controlKeys: { ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right' },
}, () => import('@/games/starfall/game'))
