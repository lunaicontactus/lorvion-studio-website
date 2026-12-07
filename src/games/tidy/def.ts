/** 모모의 차고 정리 대작전 — how the arcade lists it (the game loads on open). */
import { L } from '@/systems/i18n'
import { lazyGame } from '@/games/v2/lazy'

export const TIDY_GAME = lazyGame({
  id: 'tidy',
  title: L('모모의 차고 정리 대작전', 'Momo’s Big Garage Tidy-Up'),
  hint: L(
    '모모가 어질러 놓은 물건을 알맞은 상자에 넣어요! 연달아 맞히면 콤보로 점수가 ×4까지, 틀리면 2초가 줄어요. 더미를 다 치우면 더 큰 더미가 오고, 레븐이 정리한 물건을 건드리러 오면 눌러서 쫓아요.',
    'Put Momo’s mess in the right boxes! Sort in a row for a combo up to ×4; a wrong box costs 2 seconds. Clear a pile and a bigger one comes — and if Reven sneaks in to knock things over, tap her away.',
  ),
  controls: [
    { keys: L('끌어다 놓기 / 물건 → 상자 클릭', 'Drag / click thing → box'), touch: L('끌어다 놓기 / 물건 → 상자 누르기', 'Drag / tap thing → box'), does: L('물건 정리 (+10 × 콤보)', 'Put a thing away (+10 × combo)') },
    { keys: L('← → 고르기 · 1–5 상자', '← → choose · 1–5 box'), touch: L('레븐 누르기', 'Tap Reven'), does: L('키보드 정리 · 레븐 쫓기 (0 / R, +30)', 'Sort by keyboard · shoo Reven (0 / R, +30)') },
    { keys: L('콤보 5 · 10 · 20', 'Combo 5 · 10 · 20'), touch: L('콤보 5 · 10 · 20', 'Combo 5 · 10 · 20'), does: L('점수 ×2 · ×3 · ×4 FEVER', 'Points ×2 · ×3 · ×4 FEVER') },
  ],
  // The round's own length (TIDY_SECONDS in ./round.ts; test/tidy.test.ts keeps the two equal). Not
  // imported: that would pull the rules into the garage's chunk instead of the game's own.
  seconds: 60,
  holdKeys: [],
  controlKeys: { ArrowLeft: 'prev', ArrowUp: 'prev', a: 'prev', A: 'prev', ArrowRight: 'next', ArrowDown: 'next', d: 'next', D: 'next', '0': 'shoo', r: 'shoo', R: 'shoo' },
  who: 'momo',
  skin: 'v2',
}, () => import('@/games/tidy/game'))
