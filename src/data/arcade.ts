/**
 * The ARCADE page's list (EUNGARAGE 2.0, PART 14), as plain data so the page
 * does not have to load the games to describe them. test/arcade.test.ts keeps
 * it in step with the real registry (src/games/registry.ts): same ids, same
 * titles, same hints, in the visitor's language (src/systems/i18n.ts).
 *
 * `play` opens the game straight from the menu: into the garage without the
 * door (#garage) and the game opens — in the garage for the arcade's own
 * games, out in the playground for the three that live in its buildings.
 */
import { L } from '@/systems/i18n'

export interface ArcadeEntry {
  readonly id: string
  readonly title: string
  readonly hint: string
  readonly who: string
  readonly where: 'arcade' | 'playground'
  readonly seconds: number
  /** Counts towards the three stars that open the secret door. */
  readonly secret: boolean
  /** One word for the cartridge's sticker. */
  readonly tag: string
}

export const ARCADE: readonly ArcadeEntry[] = [
  { id: 'ideas', who: 'momo', where: 'arcade', seconds: 45, secret: false, tag: L('순발력', 'Reflex'),
    title: L('모모의 아이디어 모으기', 'Momo’s Idea Catch'),
    hint: L('아이디어가 사라지기 전에 빨리 눌러요! 황금 아이디어를 놓치거나 보통 아이디어를 4개 놓치거나 졸음 구름을 누르면 배터리가 한 칸 닳고(4칸), 12연속이면 FEVER ×3!', 'Tap the ideas before they fade! Miss a golden one or any four, or tap the sleepy cloud, and the battery loses a spark (4 in all) — 12 in a row is FEVER ×3!') },
  { id: 'memory', who: 'ruki', where: 'arcade', seconds: 70, secret: false, tag: L('기억력', 'Memory'),
    title: L('루키의 짝 맞추기', 'Ruki’s Memory Match'),
    hint: L('처음 한순간 보이는 카드를 기억해 같은 그림 두 장을 찾아요. 단계마다 카드가 늘고, 2단계부터는 틀린 짝 두 번마다 루키가 카드 두 장의 자리를 바꿔요. 잘 지켜봐요!', 'Remember the cards from the first quick look and find the matching pairs. Every stage has more cards, and from stage 2 Ruki swaps two cards after every second wrong pair — watch them move!') },
  { id: 'treat', who: 'reven', where: 'arcade', seconds: 60, secret: false, tag: L('추리', 'Puzzle'),
    title: L('임레븐의 간식 찾기', 'Reven’s Snack Hunt'),
    hint: L('레븐이 숨긴 간식을 연달아 찾아요. 발자국이 많을수록 가깝고, 냄새 맡기를 다 쓰면 하트 -1. 두 번 연달아 멀어지면 레븐이 간식을 옆 칸으로 옮겨요!', 'Find Reven’s snacks one after another. More paw prints means closer; run out of sniffs and lose a heart. Go colder twice in a row and Reven moves the snack!') },
  { id: 'story', who: 'poko', where: 'arcade', seconds: 90, secret: false, tag: L('이야기', 'Story'),
    title: L('포코의 이야기 퍼즐', 'Poko’s Story Puzzle'),
    hint: L('장면을 일어난 순서대로 빠르게 눌러요. 포코가 끼워 넣은 반전 카드는 피하고, 실수 없이 끝내면 PERFECT 연속 보너스!', 'Tap the scenes in the order they happen, fast. Dodge the twist Poko made up — no mistakes means a PERFECT streak bonus!') },
  { id: 'tidy', who: 'momo', where: 'arcade', seconds: 60, secret: false, tag: L('정리', 'Tidy'),
    title: L('모모의 차고 정리 대작전', 'Momo’s Big Garage Tidy-Up'),
    hint: L('모모가 어질러 놓은 물건을 알맞은 상자에 넣어요! 연달아 맞히면 콤보로 점수가 ×4까지, 틀리면 2초가 줄어요. 더미를 다 치우면 더 큰 더미가 오고, 레븐이 정리한 물건을 건드리러 오면 눌러서 쫓아요.', 'Put Momo’s mess in the right boxes! Sort in a row for a combo up to ×4; a wrong box costs 2 seconds. Clear a pile and a bigger one comes — and if Reven sneaks in to knock things over, tap her away.') },
  { id: 'starfall', who: 'momo', where: 'arcade', seconds: 60, secret: false, tag: L('받기', 'Catch'),
    title: L('별똥별 받기', 'Starfall Catch'),
    hint: L('별을 연달아 받을수록 점수가 ×5까지 올라가요(별을 땅에 떨어뜨리면 ×1)! 비구름과 번개에 맞으면 하트 −1(3개), 분홍 소원별을 받으면 잠깐 별들이 모모에게 끌려와요.', 'Catch stars in a row to climb up to ×5 (one hitting the roof resets it)! Rain clouds and bolts cost a heart (3 in all), and a pink wish-star pulls the stars to Momo for a moment.') },
  { id: 'bugs', who: 'nunu', where: 'arcade', seconds: 45, secret: false, tag: L('반응', 'Reaction'),
    title: L('김로드의 버그 잡기', 'Kim Rod’s Bug Hunt'),
    hint: L('버그를 빨리 눌러 잡아요(파란 도망 버그는 옆 화면으로 뛰고, 왕관 보스는 세 번)! 초록 코드·노란 배지를 누르거나 보스를 놓치면 하트 −1(3개), 8연속이면 BUILD PASSED!', 'Squash the bugs fast — blue runners hop away, the crowned boss takes three taps! Tap green code or a yellow badge, or let the boss go, and lose a heart (3 in all); 8 in a row is BUILD PASSED!') },
  { id: 'mugunghwa', title: '요미의 과자 몰래 먹기', who: 'yomi', where: 'playground', seconds: 45, secret: true, tag: L('눈치', 'Sneak'),
    hint: '누르고 있으면 요미가 몰래 과자를 먹어요. 포코가 고개를 들면(?) 바로 손을 떼세요!' },
  { id: 'snack', title: '크루 야식 심부름', who: 'ruki', where: 'playground', seconds: 30, secret: true, tag: L('심부름', 'Errand'),
    hint: '말풍선 속 야식을 골라 건네주세요. 틀리면 시간이 깎여요.' },
  { id: 'parcel', title: '모모의 택배 배달', who: 'momo', where: 'playground', seconds: 60, secret: true, tag: L('달리기', 'Run'),
    hint: '모모가 택배를 들고 불 켜진 문까지! 도깨비불 유령에 닿으면 택배를 놓쳐요.' },
]

export const playHref = (id: string): string => `/?play=${encodeURIComponent(id)}#garage`
