/**
 * POKO's short stories (EUNGARAGE 2.0): each a few panels, in Korean and
 * English, drawn with the crew's own frames. The order has to be readable
 * from the words alone, so every panel carries its own "then".
 */
import type { Act, Dir } from '@/games/v2/art'

export interface Panel {
  readonly ko: string
  readonly en: string
  readonly who: string
  readonly act: Act
  readonly dir: Dir
  /** A small picture word beside the frame (decorative). */
  readonly mark: string
}

export interface Story {
  readonly id: string
  readonly titleKo: string
  readonly titleEn: string
  readonly panels: readonly Panel[]
}

export const STORIES: readonly Story[] = [
  {
    id: 'momo-idea', titleKo: '모모의 아이디어', titleEn: 'Momo’s idea',
    panels: [
      { ko: '모모가 노트북 앞에서 끙끙 고민해요.', en: 'Momo frowns at her laptop, thinking hard.', who: 'momo', act: 'work', dir: 'front', mark: '💭' },
      { ko: '반짝! 드디어 머리 위에 전구가 켜졌어요.', en: 'Ping! At last a light bulb goes on.', who: 'momo', act: 'look', dir: 'front', mark: '💡' },
      { ko: '신난 모모가 크루에게 손을 흔들며 알려요.', en: 'Excited, Momo waves to tell the crew.', who: 'momo', act: 'wave', dir: 'front', mark: '📣' },
    ],
  },
  {
    id: 'nunu-bug', titleKo: '누누와 버그', titleEn: 'Nunu and the bug',
    panels: [
      { ko: '누누가 게임을 켜자 화면이 멈춰 버렸어요.', en: 'Nunu starts the game and the screen freezes.', who: 'nunu', act: 'work', dir: 'front', mark: '🐞' },
      { ko: '누누가 코드를 한 줄씩 꼼꼼히 살펴봐요.', en: 'Nunu reads the code carefully, line by line.', who: 'nunu', act: 'look', dir: 'front', mark: '🔍' },
      { ko: '버그를 잡았다! 누누가 만세를 불러요.', en: 'Bug caught! Nunu cheers.', who: 'nunu', act: 'wave', dir: 'front', mark: '🎉' },
    ],
  },
  {
    id: 'yomi-song', titleKo: '요미의 노래', titleEn: 'Yomi’s song',
    panels: [
      { ko: '요미가 헤드폰을 쓰고 밤의 소리를 들어요.', en: 'Yomi puts on headphones and listens to the night.', who: 'yomi', act: 'idle', dir: 'front', mark: '🎧' },
      { ko: '떠오른 멜로디를 카세트에 녹음해요.', en: 'She records the tune in her head onto a cassette.', who: 'yomi', act: 'work', dir: 'front', mark: '📼' },
      { ko: '녹음이 끝나자 크루를 불러 들려줘요.', en: 'Recording done, she calls the crew to listen.', who: 'yomi', act: 'wave', dir: 'front', mark: '🎶' },
      { ko: '모두의 박수에 요미가 수줍게 앉아 웃어요.', en: 'Everyone claps, and Yomi sits down with a shy smile.', who: 'yomi', act: 'sit', dir: 'front', mark: '👏' },
    ],
  },
  {
    id: 'reven-nap', titleKo: '레븐의 낮잠', titleEn: 'Reven’s nap',
    panels: [
      { ko: '레븐이 털실 공을 쫓아 신나게 달려요.', en: 'Reven dashes after a ball of yarn.', who: 'reven', act: 'walk', dir: 'right', mark: '🧶' },
      { ko: '실컷 놀고 나니 하품이 쏟아져요.', en: 'After all that play, the yawns come.', who: 'reven', act: 'look', dir: 'front', mark: '🥱' },
      { ko: '레븐이 쿠션 위에 동그랗게 자리를 잡아요.', en: 'Reven curls up on a cushion.', who: 'reven', act: 'sit', dir: 'front', mark: '🛋️' },
      { ko: '쿨쿨… 달콤한 낮잠에 빠졌어요.', en: 'Zzz… fast asleep in a sweet nap.', who: 'reven', act: 'sit', dir: 'left', mark: '💤' },
    ],
  },
  {
    id: 'poko-tale', titleKo: '포코의 이야기', titleEn: 'Poko’s tale',
    panels: [
      { ko: '포코가 밤하늘을 보며 새 이야기를 떠올려요.', en: 'Poko looks at the night sky and dreams up a story.', who: 'poko', act: 'look', dir: 'front', mark: '🌙' },
      { ko: '깃펜을 들고 노트에 첫 문장을 써요.', en: 'Quill in hand, he writes the first line.', who: 'poko', act: 'work', dir: 'front', mark: '✒️' },
      { ko: '막히는 부분은 루키가 자료를 찾아 도와줘요.', en: 'Stuck, he gets help: Ruki finds the notes he needs.', who: 'ruki', act: 'work', dir: 'front', mark: '📚' },
      { ko: '완성! 포코가 크루에게 이야기를 읽어 줘요.', en: 'Done! Poko reads the story to the crew.', who: 'poko', act: 'wave', dir: 'front', mark: '📖' },
    ],
  },
  {
    id: 'ruki-search', titleKo: '루키의 조사', titleEn: 'Ruki’s research',
    panels: [
      { ko: '루키가 궁금한 것을 하나 발견했어요.', en: 'Ruki notices something curious.', who: 'ruki', act: 'look', dir: 'front', mark: '❓' },
      { ko: '바로 책을 펼쳐 자료를 찾기 시작해요.', en: 'Straight away she opens a book to look it up.', who: 'ruki', act: 'work', dir: 'front', mark: '📘' },
      { ko: '자리에 앉아 찾은 내용을 꼼꼼히 정리해요.', en: 'She sits down and writes up what she found.', who: 'ruki', act: 'sit', dir: 'front', mark: '📝' },
      { ko: '알아냈다! 루키가 크루에게 손을 흔들어요.', en: 'Figured it out! Ruki waves to the crew.', who: 'ruki', act: 'wave', dir: 'front', mark: '✨' },
    ],
  },
]
