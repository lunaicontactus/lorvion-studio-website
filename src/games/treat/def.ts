/** 임레븐의 간식 찾기 — how the arcade lists it (the game loads on open). */
import { L } from '@/systems/i18n'
import { lazyGame } from '@/games/v2/lazy'

export const TREAT_GAME = lazyGame({
  id: 'treat',
  title: L('임레븐의 간식 찾기', 'Reven’s Snack Hunt'),
  hint: L(
    '레븐이 숨긴 간식을 연달아 찾아요. 발자국이 많을수록 가깝고, 냄새 맡기를 다 쓰면 하트 -1. 두 번 연달아 멀어지면 레븐이 간식을 옆 칸으로 옮겨요!',
    'Find Reven’s snacks one after another. More paw prints means closer; run out of sniffs and lose a heart. Go colder twice in a row and Reven moves the snack!',
  ),
  controls: [
    { keys: L('클릭 / 방향키 + Enter', 'Click / arrows + Enter'), touch: L('칸 누르기', 'Tap a square'), does: L('냄새 맡기', 'Sniff') },
    { keys: L('발자국 3개', '3 prints'), touch: L('발자국 3개', '3 prints'), does: L('바로 옆 · 간식 쪽을 가리켜요', 'Right next to it · they point at it') },
    { keys: L('❄❄ 두 번 멀어짐', '❄❄ colder twice'), touch: L('❄❄ 두 번 멀어짐', '❄❄ colder twice'), does: L('레븐이 간식을 옆 칸으로 옮겨요', 'Reven moves the snack next door') },
  ],
  // The round's own length (TREAT_SECONDS in ./round.ts; test/arcade-crew.test.ts
  // keeps the two equal). Not imported: that would pull the rules into the
  // garage's chunk instead of the game's own.
  seconds: 60,
  holdKeys: [],
  controlKeys: { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' },
  who: 'reven',
  skin: 'v2',
}, () => import('@/games/treat/game'))
