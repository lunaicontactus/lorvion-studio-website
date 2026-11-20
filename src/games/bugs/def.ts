/**
 * 김로드의 버그 잡기 — how the arcade lists it. The game (./game.ts) is
 * fetched when it is opened, to keep the garage's own chunk small.
 */
import { L } from '@/systems/i18n'
import { lazyGame } from '@/games/v2/lazy'

export const BUGS_GAME = lazyGame({
  id: 'bugs',
  title: L('김로드의 버그 잡기', 'Kim Rod’s Bug Hunt'),
  hint: L('화면에 나타난 버그를 눌러 잡아요. 초록 정상 코드와 노란 빌드 배지는 누르면 안 돼요!', 'Tap the bugs that pop up on the screens. Never tap the green working code or the yellow build badge!'),
  controls: [
    { keys: L('1–9 / 클릭', '1–9 / click'), touch: L('버그 누르기', 'Tap a bug'), does: L('🐞 빨간 버그만 잡기', 'Catch only the red 🐞 bugs') },
    { keys: L('초록 코드 · 노란 배지', 'Green code · yellow badge'), touch: L('초록 코드 · 노란 배지', 'Green code · yellow badge'), does: L('누르면 감점!', 'Tapping them costs points!') },
  ],
  who: 'nunu',
  skin: 'v2',
  seconds: 45,
  holdKeys: [],
  // The nine screens (CELLS in ./round.ts) are the number keys 1–9.
  controlKeys: Object.fromEntries(Array.from({ length: 9 }, (_, i) => [String(i + 1), `c${i}`])),
}, () => import('@/games/bugs/game'))
