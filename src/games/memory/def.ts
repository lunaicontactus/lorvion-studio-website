/** 루키의 짝 맞추기 — how the arcade lists it (the game loads on open). */
import { L } from '@/systems/i18n'
import { lazyGame } from '@/games/v2/lazy'

export const MEMORY_GAME = lazyGame({
  id: 'memory',
  title: L('루키의 짝 맞추기', 'Ruki’s Memory Match'),
  hint: L(
    '처음 한순간 보이는 카드를 기억해 같은 그림 두 장을 찾아요. 단계마다 카드가 늘고, 2단계부터는 틀린 짝 두 번마다 루키가 카드 두 장의 자리를 바꿔요. 잘 지켜봐요!',
    'Remember the cards from the first quick look and find the matching pairs. Every stage has more cards, and from stage 2 Ruki swaps two cards after every second wrong pair — watch them move!',
  ),
  controls: [
    { keys: L('클릭 / 방향키 + Enter', 'Click / arrows + Enter'), touch: L('카드 누르기', 'Tap a card'), does: L('카드 뒤집기', 'Turn a card') },
    { keys: L('짝 연속', 'Pairs in a row'), touch: L('짝 연속', 'Pairs in a row'), does: L('점수 ×2 · ×3', 'Points ×2 · ×3') },
    { keys: L('틀린 짝', 'Wrong pair'), touch: L('틀린 짝', 'Wrong pair'), does: L('시간 -1초', '-1 second') },
  ],
  // The round's own length (MEMORY_SECONDS in ./round.ts; test/arcade-crew.test.ts
  // keeps the two equal). Not imported: that would pull the rules into the
  // garage's chunk instead of the game's own.
  seconds: 70,
  holdKeys: [],
  controlKeys: { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' },
  who: 'ruki',
  skin: 'v2',
}, () => import('@/games/memory/game'))
