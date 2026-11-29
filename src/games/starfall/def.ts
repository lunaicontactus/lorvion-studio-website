/**
 * 별똥별 받기 — how the arcade lists it. The game (./game.ts) is fetched when
 * it is opened, to keep the garage's own chunk small (e2e/perf-k.spec.ts).
 */
import { L } from '@/systems/i18n'
import { lazyGame } from '@/games/v2/lazy'

export const STARFALL_GAME = lazyGame({
  id: 'starfall',
  title: L('별똥별 받기', 'Starfall Catch'),
  hint: L(
    '별을 연달아 받을수록 점수가 ×5까지 올라가요(별을 땅에 떨어뜨리면 ×1)! 비구름과 번개에 맞으면 하트 −1(3개), 분홍 소원별을 받으면 잠깐 별들이 모모에게 끌려와요.',
    'Catch stars in a row to climb up to ×5 (one hitting the roof resets it)! Rain clouds and bolts cost a heart (3 in all), and a pink wish-star pulls the stars to Momo for a moment.',
  ),
  controls: [
    { keys: L('← → / 마우스 끌기', '← → / drag'), touch: L('◀ ▶ 또는 화면 끌기', '◀ ▶ or drag'), does: L('움직이기', 'Move') },
    { keys: L('비구름 · 번개', 'Clouds · bolts'), touch: L('비구름 · 번개', 'Clouds · bolts'), does: L('피하기! 맞으면 하트 −1', 'Dodge! A hit costs a heart') },
    { keys: L('분홍 소원별', 'Pink wish-star'), touch: L('분홍 소원별', 'Pink wish-star'), does: L('4초 동안 별 자석', 'A 4-second star magnet') },
  ],
  who: 'momo',
  skin: 'v2',
  seconds: 60,
  holdKeys: [],
  controlKeys: { ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right' },
}, () => import('@/games/starfall/game'))
