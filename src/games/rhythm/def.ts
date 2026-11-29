/** 요미의 리듬 게임 — how the arcade lists it (the game loads on open). */
import { L } from '@/systems/i18n'
import { lazyGame } from '@/games/v2/lazy'

export const RHYTHM_GAME = lazyGame({
  id: 'rhythm',
  title: L('요미의 리듬 게임', 'Yomi’s Rhythm'),
  hint: L(
    '차고의 노래에 맞춰 음표가 선에 닿는 순간 그 줄을 눌러요. 갈수록 빨라지고, 요미의 헤드폰이 떨어지면 더 빨라져요! 놓치면 체력이 줄고, 다 닳으면 끝이에요.',
    'Hit each lane the moment its note touches the line, to the garage’s song. It speeds up, and when Yomi drops her headphones it gets faster still! Misses cost life — run out and it’s over.',
  ),
  controls: [
    { keys: '← ↓ →  /  A S D', touch: L('아래 버튼 세 개', 'The three pads'), does: L('줄 누르기 (두 줄 동시도)', 'Hit a lane (two at once, too)') },
    { keys: L('선에 딱 맞게', 'Right on the line'), touch: L('선에 딱 맞게', 'Right on the line'), does: 'PERFECT 100 · GOOD 50' },
    { keys: L('콤보 8 · 20 · 40', 'Combo 8 · 20 · 40'), touch: L('콤보 8 · 20 · 40', 'Combo 8 · 20 · 40'), does: L('점수 ×2 · ×3 · ×4 FEVER', 'Points ×2 · ×3 · ×4 FEVER') },
  ],
  // The round's own length (RHYTHM_SECONDS in ./round.ts; test/arcade-crew.test.ts
  // keeps the two equal). Not imported: that would pull the rules into the
  // garage's chunk instead of the game's own.
  seconds: 60,
  holdKeys: [],
  controlKeys: { ArrowLeft: 'l0', ArrowDown: 'l1', ArrowRight: 'l2', a: 'l0', s: 'l1', d: 'l2', A: 'l0', S: 'l1', D: 'l2', j: 'l0', k: 'l1', l: 'l2' },
  who: 'yomi',
  skin: 'v2',
}, () => import('@/games/rhythm/game'))
