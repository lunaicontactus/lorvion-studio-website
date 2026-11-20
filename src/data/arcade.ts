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
    hint: L('모모 머리 위로 떠오르는 전구와 별을 눌러 모아요. 쉬지 않고 이어 잡으면 콤보 점수가 두 배, 세 배! 졸음 구름은 누르지 마세요.', 'Tap the bulbs and stars that pop up over Momo’s desk. Keep catching for a double and triple combo! Don’t tap the sleepy cloud.') },
  { id: 'memory', who: 'ruki', where: 'arcade', seconds: 90, secret: false, tag: L('기억력', 'Memory'),
    title: L('루키의 짝 맞추기', 'Ruki’s Memory Match'),
    hint: L('루키의 연구 카드 16장 속 같은 그림 두 장을 찾아요. 빨리, 적게 뒤집을수록 보너스가 커요.', 'Find the matching pairs among Ruki’s 16 research cards. The faster and the fewer tries, the bigger the bonus.') },
  { id: 'treat', who: 'reven', where: 'arcade', seconds: 60, secret: false, tag: L('추리', 'Puzzle'),
    title: L('임레븐의 간식 찾기', 'Reven’s Snack Hunt'),
    hint: L('레븐이 방 어딘가에 간식을 숨겼어요. 칸을 눌러 냄새를 맡으면 고양이 발자국이 간식 쪽을 가리켜요. 발자국이 많을수록 가까워요!', 'Reven hid a treat somewhere in the room. Sniff a square and the cat’s paw prints point towards it. The more prints, the closer you are!') },
  { id: 'story', who: 'poko', where: 'arcade', seconds: 90, secret: false, tag: L('이야기', 'Story'),
    title: L('포코의 이야기 퍼즐', 'Poko’s Story Puzzle'),
    hint: L('포코의 이야기 장면이 뒤섞였어요. 일어난 순서대로 장면을 눌러 이야기를 완성해요. 다섯 편을 빨리 끝낼수록 보너스!', 'Poko’s story scenes got shuffled. Tap them in the order they happen to finish each story. Five stories — the faster, the bigger the bonus!') },
  { id: 'rhythm', who: 'yomi', where: 'arcade', seconds: 40, secret: false, tag: L('리듬', 'Rhythm'),
    title: L('요미의 리듬 게임', 'Yomi’s Rhythm'),
    hint: L('차고의 노래(GARAGE 88.1)에 맞춰 음표가 내려와요. 음표가 선에 닿는 순간 그 줄을 눌러요. 소리를 꺼도 화면의 박자를 보고 할 수 있어요.', 'Notes fall to the beat of the garage’s song (GARAGE 88.1). Press a lane the moment its note touches the line. With the sound off, follow the beat on screen.') },
  { id: 'starfall', who: 'momo', where: 'arcade', seconds: 60, secret: false, tag: L('받기', 'Catch'),
    title: L('별똥별 받기', 'Starfall Catch'),
    hint: L('하늘에서 별이 떨어져요! 모모를 움직여 받아요. 분홍 소원별은 50점.', 'Stars are falling! Move Momo to catch them. A pink wish-star is 50 points.') },
  { id: 'bugs', who: 'nunu', where: 'arcade', seconds: 45, secret: false, tag: L('반응', 'Reaction'),
    title: L('김로드의 버그 잡기', 'Kim Rod’s Bug Hunt'),
    hint: L('화면에 나타난 버그를 눌러 잡아요. 초록 정상 코드와 노란 빌드 배지는 누르면 안 돼요!', 'Tap the bugs that pop up on the screens. Never tap the green working code or the yellow build badge!') },
  { id: 'mugunghwa', title: '요미의 과자 몰래 먹기', who: 'yomi', where: 'playground', seconds: 45, secret: true, tag: L('눈치', 'Sneak'),
    hint: '누르고 있으면 요미가 몰래 과자를 먹어요. 포코가 고개를 들면(?) 바로 손을 떼세요!' },
  { id: 'snack', title: '크루 야식 심부름', who: 'ruki', where: 'playground', seconds: 30, secret: true, tag: L('심부름', 'Errand'),
    hint: '말풍선 속 야식을 골라 건네주세요. 틀리면 시간이 깎여요.' },
  { id: 'parcel', title: '모모의 택배 배달', who: 'momo', where: 'playground', seconds: 60, secret: true, tag: L('달리기', 'Run'),
    hint: '모모가 택배를 들고 불 켜진 문까지! 도깨비불 유령에 닿으면 택배를 놓쳐요.' },
]

export const playHref = (id: string): string => `/?play=${encodeURIComponent(id)}#garage`
