/** 포코의 이야기 퍼즐 — how the arcade lists it (the game loads on open). */
import { L } from '@/systems/i18n'
import { lazyGame } from '@/games/v2/lazy'

export const STORY_GAME = lazyGame({
  id: 'story',
  title: L('포코의 이야기 퍼즐', 'Poko’s Story Puzzle'),
  hint: L(
    '포코의 이야기 장면이 뒤섞였어요. 일어난 순서대로 장면을 눌러 이야기를 완성해요. 다섯 편을 빨리 끝낼수록 보너스!',
    'Poko’s story scenes got shuffled. Tap them in the order they happen to finish each story. Five stories — the faster, the bigger the bonus!',
  ),
  controls: [
    { keys: L('1–4 / 클릭', '1–4 / click'), touch: L('장면 누르기', 'Tap a scene'), does: L('다음 순서에 놓기', 'Put it next') },
    { keys: L('놓은 장면 다시', 'A placed scene'), touch: L('놓은 장면 다시', 'A placed scene'), does: L('빼기', 'Take it back') },
  ],
  // The round's own length (STORY_SECONDS in ./round.ts; test/arcade-crew.test.ts
  // keeps the two equal). Not imported: that would pull the rules into the
  // garage's chunk instead of the game's own.
  seconds: 90,
  holdKeys: [],
  who: 'poko',
  skin: 'v2',
}, () => import('@/games/story/game'))
