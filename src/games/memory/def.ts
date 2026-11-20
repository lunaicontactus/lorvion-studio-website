/** 루키의 짝 맞추기 — how the arcade lists it (the game loads on open). */
import { L } from '@/systems/i18n'
import { lazyGame } from '@/games/v2/lazy'

export const MEMORY_GAME = lazyGame({
  id: 'memory',
  title: L('루키의 짝 맞추기', 'Ruki’s Memory Match'),
  hint: L(
    '루키의 연구 카드 16장 속 같은 그림 두 장을 찾아요. 빨리, 적게 뒤집을수록 보너스가 커요.',
    'Find the matching pairs among Ruki’s 16 research cards. The faster and the fewer tries, the bigger the bonus.',
  ),
  controls: [
    { keys: L('클릭 / 방향키 + Enter', 'Click / arrows + Enter'), touch: L('카드 누르기', 'Tap a card'), does: L('카드 뒤집기', 'Turn a card') },
    { keys: L('짝 연속', 'Pairs in a row'), touch: L('짝 연속', 'Pairs in a row'), does: L('보너스 점수', 'Bonus points') },
  ],
  // The round's own length (MEMORY_SECONDS in ./round.ts; test/arcade-crew.test.ts
  // keeps the two equal). Not imported: that would pull the rules into the
  // garage's chunk instead of the game's own.
  seconds: 90,
  holdKeys: [],
  controlKeys: { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' },
  who: 'ruki',
  skin: 'v2',
}, () => import('@/games/memory/game'))
