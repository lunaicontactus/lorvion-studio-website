/**
 * 김로드의 버그 잡기 — how the arcade lists it. The game (./game.ts) is
 * fetched when it is opened, to keep the garage's own chunk small.
 */
import { L } from '@/systems/i18n'
import { lazyGame } from '@/games/v2/lazy'

export const BUGS_GAME = lazyGame({
  id: 'bugs',
  title: L('김로드의 버그 잡기', 'Kim Rod’s Bug Hunt'),
  hint: L(
    '버그를 빨리 눌러 잡아요(파란 도망 버그는 옆 화면으로 뛰고, 왕관 보스는 세 번)! 초록 코드·노란 배지를 누르거나 보스를 놓치면 하트 −1(3개), 8연속이면 BUILD PASSED!',
    'Squash the bugs fast — blue runners hop away, the crowned boss takes three taps! Tap green code or a yellow badge, or let the boss go, and lose a heart (3 in all); 8 in a row is BUILD PASSED!',
  ),
  controls: [
    { keys: L('1–9 / 클릭', '1–9 / click'), touch: L('버그 누르기', 'Tap a bug'), does: L('🐞 버그만 잡기 · 보스는 3번', 'Catch only bugs 🐞 · boss takes 3') },
    { keys: L('초록 코드 · 노란 배지', 'Green code · yellow badge'), touch: L('초록 코드 · 노란 배지', 'Green code · yellow badge'), does: L('누르면 하트 −1!', 'Tapping one costs a heart!') },
    { keys: L('8연속', '8 in a row'), touch: L('8연속', '8 in a row'), does: L('BUILD PASSED · 점수 ×2, ×3', 'BUILD PASSED · score ×2, ×3') },
  ],
  who: 'nunu',
  skin: 'v2',
  seconds: 45,
  holdKeys: [],
  // The nine screens (CELLS in ./round.ts) are the number keys 1–9.
  controlKeys: Object.fromEntries(Array.from({ length: 9 }, (_, i) => [String(i + 1), `c${i}`])),
}, () => import('@/games/bugs/game'))
