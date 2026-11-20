/**
 * 모모의 아이디어 모으기 — how the arcade lists it. The game itself is
 * fetched when it is opened (src/games/v2/lazy.ts).
 */
import { L } from '@/systems/i18n'
import { lazyGame } from '@/games/v2/lazy'

export const IDEAS_GAME = lazyGame({
  id: 'ideas',
  title: L('모모의 아이디어 모으기', 'Momo’s Idea Catch'),
  hint: L(
    '모모 머리 위로 떠오르는 전구와 별을 눌러 모아요. 쉬지 않고 이어 잡으면 콤보 점수가 두 배, 세 배! 졸음 구름은 누르지 마세요.',
    'Tap the bulbs and stars that pop up over Momo’s desk. Keep catching for a double and triple combo! Don’t tap the sleepy cloud.',
  ),
  controls: [
    { keys: L('1–9 / 마우스', '1–9 / mouse'), touch: L('누르기', 'Tap'), does: L('아이디어 잡기', 'Catch an idea') },
    { keys: L('연속으로', 'In a row'), touch: L('연속으로', 'In a row'), does: L('5연속 ×2 · 10연속 ×3', '5 in a row ×2 · 10 ×3') },
  ],
  // The round's own length (IDEAS_SECONDS in ./round.ts; test/arcade-crew.test.ts
  // keeps the two equal). Not imported: that would pull the rules into the
  // garage's chunk instead of the game's own.
  seconds: 45,
  holdKeys: [],
  who: 'momo',
  skin: 'v2',
}, () => import('@/games/ideas/game'))
