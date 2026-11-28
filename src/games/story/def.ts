/** 포코의 이야기 퍼즐 — how the arcade lists it (the game loads on open). */
import { L } from '@/systems/i18n'
import { lazyGame } from '@/games/v2/lazy'

export const STORY_GAME = lazyGame({
  id: 'story',
  title: L('포코의 이야기 퍼즐', 'Poko’s Story Puzzle'),
  hint: L(
    '장면을 일어난 순서대로 빠르게 눌러요. 포코가 끼워 넣은 반전 카드는 피하고, 실수 없이 끝내면 PERFECT 연속 보너스!',
    'Tap the scenes in the order they happen, fast. Dodge the twist Poko made up — no mistakes means a PERFECT streak bonus!',
  ),
  controls: [
    { keys: L('1–6 / 클릭', '1–6 / click'), touch: L('장면 누르기', 'Tap a scene'), does: L('다음 장면 놓기 (틀리면 -2초)', 'Place the next scene (wrong: -2s)') },
    { keys: L('반전 카드', 'Twist card'), touch: L('반전 카드', 'Twist card'), does: L('누르지 않기 (누르면 -3초)', 'Leave it (tapped: -3s)') },
    { keys: L('이야기 시간 초과', 'Story timer out'), touch: L('이야기 시간 초과', 'Story timer out'), does: L('하트 -1 · 3개 다 잃으면 끝', '-1 heart · lose all 3 and it ends') },
  ],
  // The round's own length (STORY_SECONDS in ./round.ts; test/arcade-crew.test.ts
  // keeps the two equal). Not imported: that would pull the rules into the
  // garage's chunk instead of the game's own.
  seconds: 90,
  holdKeys: [],
  who: 'poko',
  skin: 'v2',
}, () => import('@/games/story/game'))
