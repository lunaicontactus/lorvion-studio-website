/** 임레븐의 간식 찾기 — how the arcade lists it (the game loads on open). */
import { L } from '@/systems/i18n'
import { lazyGame } from '@/games/v2/lazy'

export const TREAT_GAME = lazyGame({
  id: 'treat',
  title: L('임레븐의 간식 찾기', 'Reven’s Snack Hunt'),
  hint: L(
    '레븐이 방 어딘가에 간식을 숨겼어요. 칸을 눌러 냄새를 맡으면 고양이 발자국이 간식 쪽을 가리켜요. 발자국이 많을수록 가까워요!',
    'Reven hid a treat somewhere in the room. Sniff a square and the cat’s paw prints point towards it. The more prints, the closer you are!',
  ),
  controls: [
    { keys: L('클릭 / 방향키 + Enter', 'Click / arrows + Enter'), touch: L('칸 누르기', 'Tap a square'), does: L('냄새 맡기', 'Sniff') },
    { keys: L('발자국 3개', '3 prints'), touch: L('발자국 3개', '3 prints'), does: L('간식 바로 옆', 'Right next to the treat') },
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
