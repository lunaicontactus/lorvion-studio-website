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
    '아이디어가 사라지기 전에 빨리 눌러요! 황금 아이디어를 놓치거나 보통 아이디어를 4개 놓치거나 졸음 구름을 누르면 배터리가 한 칸 닳고(4칸), 12연속이면 FEVER ×3!',
    'Tap the ideas before they fade! Miss a golden one or any four, or tap the sleepy cloud, and the battery loses a spark (4 in all) — 12 in a row is FEVER ×3!',
  ),
  controls: [
    { keys: L('1–9 / 마우스', '1–9 / mouse'), touch: L('누르기', 'Tap'), does: L('아이디어 잡기', 'Catch an idea') },
    { keys: L('연속으로', 'In a row'), touch: L('연속으로', 'In a row'), does: L('5연속 ×2 · 12연속 FEVER ×3', '5 in a row ×2 · 12 is FEVER ×3') },
    { keys: L('배터리 4칸', 'Battery: 4 sparks'), touch: L('배터리 4칸', 'Battery: 4 sparks'), does: L('다 닳으면 끝!', 'Empty ends the round!') },
  ],
  // The round's own length (IDEAS_SECONDS in ./round.ts; test/arcade-crew.test.ts
  // keeps the two equal). Not imported: that would pull the rules into the
  // garage's chunk instead of the game's own.
  seconds: 45,
  holdKeys: [],
  who: 'momo',
  skin: 'v2',
}, () => import('@/games/ideas/game'))
