/**
 * POKO's short stories (EUNGARAGE 2.0): the crew's own days in the garage,
 * in Korean and English, drawn with the crew's own frames. The order has to
 * be readable from the words alone, so every panel carries its own "then".
 *
 * Three lengths — three, four and five panels — because the round deals
 * longer stories as it goes on. And POKO's twists: one dramatic scene he
 * made up, slipped in among a story's real panels from the third story on.
 * A twist is always about a crew member who is not in that story, so it can
 * be told apart at a glance by anyone who reads fast enough.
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

const p = (who: string, act: Act, mark: string, ko: string, en: string, dir: Dir = 'front'): Panel => ({ ko, en, who, act, dir, mark })

export const STORIES: readonly Story[] = [
  // ── three panels ──
  {
    id: 'momo-idea', titleKo: '모모의 아이디어', titleEn: 'Momo’s idea',
    panels: [
      p('momo', 'work', '💭', '모모가 노트북 앞에서 끙끙 고민해요.', 'Momo frowns at her laptop, thinking.'),
      p('momo', 'look', '💡', '반짝! 머리 위에 전구가 켜졌어요.', 'Ping! A light bulb goes on.'),
      p('momo', 'wave', '📣', '신난 모모가 크루에게 알려요.', 'Excited, Momo tells the crew.'),
    ],
  },
  {
    id: 'nunu-bug', titleKo: '누누와 버그', titleEn: 'Nunu and the bug',
    panels: [
      p('nunu', 'work', '🐞', '게임을 켜자 화면이 멈춰 버렸어요.', 'Nunu starts the game; the screen freezes.'),
      p('nunu', 'look', '🔍', '누누가 코드를 한 줄씩 살펴봐요.', 'Nunu reads the code line by line.'),
      p('nunu', 'wave', '🎉', '버그를 잡았다! 누누가 만세를 불러요.', 'Bug caught! Nunu cheers.'),
    ],
  },
  {
    id: 'reven-fridge', titleKo: '레븐의 배꼽시계', titleEn: 'Reven’s tummy clock',
    panels: [
      p('reven', 'look', '🕒', '레븐이 냉장고 앞에서 “냐옹” 해요.', 'Reven sits by the fridge: “Nyaa.”'),
      p('reven', 'walk', '🐟', '간식 봉지 소리에 쪼르르 달려가요.', 'The snack bag rustles; she dashes over.', 'right'),
      p('reven', 'sit', '😸', '냠냠 먹고 나서 골골송을 불러요.', 'Munch munch, then a happy purr.'),
    ],
  },
  {
    id: 'yomi-tape', titleKo: '고장 난 카세트', titleEn: 'The broken cassette',
    panels: [
      p('yomi', 'look', '📼', '요미의 카세트가 멈춰 버렸어요.', 'Yomi’s cassette player stops.'),
      p('nunu', 'work', '🪛', '누누가 드라이버로 뚝딱 고쳐요.', 'Nunu fixes it with a screwdriver.'),
      p('yomi', 'wave', '🎶', '다시 노래가 나오자 요미가 춤춰요.', 'The music plays again; Yomi dances.'),
    ],
  },
  {
    id: 'ruki-book', titleKo: '루키의 두꺼운 책', titleEn: 'Ruki’s thick book',
    panels: [
      p('ruki', 'look', '📚', '루키가 책장에서 두꺼운 책을 꺼내요.', 'Ruki pulls a thick book off the shelf.'),
      p('ruki', 'sit', '📖', '자리에 앉아 한 장씩 읽어요.', 'She sits and reads page by page.'),
      p('ruki', 'wave', '✨', '다 읽고 크루에게 이야기해 줘요.', 'Finished, she tells the crew all about it.'),
    ],
  },
  // ── four panels ──
  {
    id: 'yomi-song', titleKo: '요미의 노래', titleEn: 'Yomi’s song',
    panels: [
      p('yomi', 'idle', '🎧', '요미가 헤드폰으로 밤의 소리를 들어요.', 'Yomi listens to the night in headphones.'),
      p('yomi', 'work', '📼', '떠오른 멜로디를 카세트에 녹음해요.', 'She records the tune onto a cassette.'),
      p('yomi', 'wave', '📢', '녹음이 끝나자 크루를 불러요.', 'Recording done, she calls the crew.'),
      p('yomi', 'sit', '👏', '모두의 박수에 수줍게 웃어요.', 'Everyone claps; Yomi smiles shyly.'),
    ],
  },
  {
    id: 'reven-nap', titleKo: '레븐의 낮잠', titleEn: 'Reven’s nap',
    panels: [
      p('reven', 'walk', '🧶', '레븐이 털실 공을 쫓아 달려요.', 'Reven chases a ball of yarn.', 'right'),
      p('reven', 'look', '🥱', '실컷 놀고 나니 하품이 나와요.', 'All played out, she yawns.'),
      p('reven', 'sit', '🛋️', '쿠션 위에 동그랗게 자리를 잡아요.', 'She curls up on a cushion.'),
      p('reven', 'sit', '💤', '쿨쿨… 달콤한 낮잠에 빠졌어요.', 'Zzz… fast asleep.', 'left'),
    ],
  },
  {
    id: 'poko-tale', titleKo: '포코의 이야기', titleEn: 'Poko’s tale',
    panels: [
      p('poko', 'look', '🌙', '포코가 밤하늘을 보며 이야기를 떠올려요.', 'Poko dreams up a story under the stars.'),
      p('poko', 'work', '✒️', '깃펜으로 노트에 첫 문장을 써요.', 'With his quill, he writes the first line.'),
      p('ruki', 'work', '📚', '막히자 루키가 자료를 찾아 줘요.', 'Stuck, he gets notes from Ruki.'),
      p('poko', 'wave', '📖', '완성! 크루에게 이야기를 읽어 줘요.', 'Done! He reads it to the crew.'),
    ],
  },
  {
    id: 'ruki-search', titleKo: '루키의 조사', titleEn: 'Ruki’s research',
    panels: [
      p('ruki', 'look', '❓', '루키가 궁금한 것을 하나 발견했어요.', 'Ruki notices something curious.'),
      p('ruki', 'work', '📘', '바로 책을 펼쳐 찾아보기 시작해요.', 'She opens a book to look it up.'),
      p('ruki', 'sit', '📝', '찾은 내용을 꼼꼼히 정리해요.', 'She writes up what she found.'),
      p('ruki', 'wave', '🙌', '알아냈다! 크루에게 손을 흔들어요.', 'Figured it out! She waves to the crew.'),
    ],
  },
  {
    id: 'momo-poster', titleKo: '차고 공연 포스터', titleEn: 'The garage gig poster',
    panels: [
      p('momo', 'look', '📋', '모모가 공연 포스터를 맡았어요.', 'Momo is asked to make the gig poster.'),
      p('momo', 'work', '✏️', '스케치북에 밑그림을 그려요.', 'She sketches it out in her sketchbook.'),
      p('momo', 'work', '🎨', '알록달록 색을 칠해요.', 'She paints it in bright colours.'),
      p('momo', 'wave', '📌', '벽에 붙이자 크루가 박수를 쳐요.', 'Up on the wall — the crew applauds.'),
    ],
  },
  // ── five panels ──
  {
    id: 'garage-day', titleKo: '차고의 하루', titleEn: 'A day in the garage',
    panels: [
      p('nunu', 'work', '🌅', '아침, 누누가 차고 셔터를 올려요.', 'Morning: Nunu rolls up the shutter.'),
      p('momo', 'work', '💻', '모모가 노트북을 켜고 일을 시작해요.', 'Momo opens her laptop and starts work.'),
      p('yomi', 'idle', '📻', '요미가 라디오를 틀어요.', 'Yomi switches on the radio.'),
      p('momo', 'look', '🍜', '점심엔 다 같이 컵라면을 먹어요.', 'Lunch: cup noodles for everyone.'),
      p('nunu', 'wave', '🌙', '밤이 되자 셔터를 내리고 인사해요.', 'Night falls; down comes the shutter.'),
    ],
  },
  {
    id: 'reven-box', titleKo: '택배 상자', titleEn: 'The parcel box',
    panels: [
      p('ruki', 'look', '📦', '차고에 커다란 택배가 도착해요.', 'A big parcel arrives at the garage.'),
      p('reven', 'look', '👃', '레븐이 상자 냄새를 킁킁 맡아요.', 'Reven sniffs the box all over.'),
      p('ruki', 'work', '🎁', '열어 보니 새 고양이 쿠션이에요.', 'Inside: a brand-new cat cushion.'),
      p('reven', 'walk', '📦', '레븐은 쿠션 말고 빈 상자로 쏙!', 'Reven ignores it and hops in the box!', 'right'),
      p('reven', 'sit', '💤', '상자 안에서 꾸벅꾸벅 졸아요.', 'She dozes off inside the box.'),
    ],
  },
  {
    id: 'nunu-game', titleKo: '누누의 새 게임', titleEn: 'Nunu’s new game',
    panels: [
      p('nunu', 'look', '🗒️', '누누가 새 게임 아이디어를 적어요.', 'Nunu jots down a new game idea.'),
      p('nunu', 'work', '⌨️', '밤새 타닥타닥 코드를 짜요.', 'Tap-tap: he codes all night.'),
      p('nunu', 'look', '🙃', '첫 실행! 캐릭터가 거꾸로 서 있어요.', 'First run: the hero stands upside down!'),
      p('nunu', 'work', '🔧', '웃음을 참으며 버그를 고쳐요.', 'Trying not to laugh, he fixes it.'),
      p('momo', 'wave', '🕹️', '크루가 첫 판을 해 보고 환호해요.', 'The crew plays the first round — hooray!'),
    ],
  },
  {
    id: 'rain-song', titleKo: '빗소리 노래', titleEn: 'The rain song',
    panels: [
      p('yomi', 'look', '🌧️', '차고 지붕에 빗방울이 톡톡 떨어져요.', 'Rain taps on the garage roof.'),
      p('yomi', 'work', '🎙️', '요미가 빗소리를 녹음해요.', 'Yomi records the sound of the rain.'),
      p('poko', 'work', '✒️', '포코가 빗소리에 맞춰 가사를 써요.', 'Poko writes words to the rain’s beat.'),
      p('yomi', 'wave', '🎵', '둘이 합쳐 노래를 완성해요.', 'Together they finish the song.'),
      p('poko', 'look', '🌈', '비가 그치고 무지개가 떠요.', 'The rain stops; a rainbow appears.'),
    ],
  },
  {
    id: 'poko-play', titleKo: '차고 연극', titleEn: 'The garage play',
    panels: [
      p('poko', 'work', '📜', '포코가 크루를 위한 연극 대본을 써요.', 'Poko writes a play for the crew.'),
      p('poko', 'wave', '🎭', '한 명씩 배역을 나눠 줘요.', 'He hands out a part to each of them.'),
      p('momo', 'look', '😆', '연습 중에 대사를 까먹어 다 같이 웃어요.', 'At practice a line is forgotten — giggles.'),
      p('poko', 'look', '🎪', '드디어 공연 날, 막이 올라요.', 'Show day: the curtain goes up.'),
      p('poko', 'wave', '👏', '막이 내리고 큰 박수가 쏟아져요.', 'The curtain falls to big applause.'),
    ],
  },
]

/** POKO's made-up scenes: dramatic, and never part of the story they are dealt into. */
export const TWISTS: readonly Panel[] = [
  p('reven', 'walk', '🪽', '그때! 레븐이 하늘을 날기 시작해요… 두둥!', 'Then! Reven starts to fly… dun dun!', 'right'),
  p('nunu', 'wave', '🦖', '갑자기 누누가 공룡으로 변신했어요!', 'Suddenly Nunu turns into a dinosaur!'),
  p('momo', 'wave', '👑', '알고 보니 모모는 별나라 공주였어요!', 'Plot twist: Momo is a star princess!'),
  p('yomi', 'idle', '⏸️', '요미의 노래 한 소절에 시간이 멈춰요!', 'One note from Yomi and time stops!'),
  p('ruki', 'look', '🐉', '루키의 책 속에서 용이 튀어나와요!', 'A dragon leaps out of Ruki’s book!'),
  p('poko', 'look', '👯', '충격! 포코에게 쌍둥이가 있었다니!', 'Shock! Poko has a secret twin!'),
  p('reven', 'sit', '🎩', '레븐이 말해요. “사실 내가 사장이다냥.”', 'Reven speaks: “I’m the real boss, nya.”'),
  p('nunu', 'look', '🛸', '차고 위에 우주선이 내려앉아요!', 'A spaceship lands on the garage roof!'),
  p('yomi', 'wave', '💎', '라디오 속에서 보석이 쏟아져요!', 'Jewels pour out of the radio!'),
]
