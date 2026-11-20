/** 요미의 리듬 게임 — how the arcade lists it (the game loads on open). */
import { L } from '@/systems/i18n'
import { lazyGame } from '@/games/v2/lazy'

export const RHYTHM_GAME = lazyGame({
  id: 'rhythm',
  title: L('요미의 리듬 게임', 'Yomi’s Rhythm'),
  hint: L(
    '차고의 노래(GARAGE 88.1)에 맞춰 음표가 내려와요. 음표가 선에 닿는 순간 그 줄을 눌러요. 소리를 꺼도 화면의 박자를 보고 할 수 있어요.',
    'Notes fall to the beat of the garage’s song (GARAGE 88.1). Press a lane the moment its note touches the line. With the sound off, follow the beat on screen.',
  ),
  controls: [
    { keys: '← ↓ →  /  A S D', touch: L('아래 버튼 세 개', 'The three pads'), does: L('줄 누르기', 'Hit a lane') },
    { keys: L('선에 딱 맞게', 'Right on the line'), touch: L('선에 딱 맞게', 'Right on the line'), does: 'PERFECT 100 · GOOD 50' },
  ],
  // The round's own length (RHYTHM_SECONDS in ./round.ts; test/arcade-crew.test.ts
  // keeps the two equal). Not imported: that would pull the rules into the
  // garage's chunk instead of the game's own.
  seconds: 40,
  holdKeys: [],
  controlKeys: { ArrowLeft: 'l0', ArrowDown: 'l1', ArrowRight: 'l2', a: 'l0', s: 'l1', d: 'l2', A: 'l0', S: 'l1', D: 'l2', j: 'l0', k: 'l1', l: 'l2' },
  who: 'yomi',
  skin: 'v2',
}, () => import('@/games/rhythm/game'))
