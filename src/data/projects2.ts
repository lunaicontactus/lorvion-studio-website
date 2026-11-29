/**
 * EUNGARAGE 2.0 — the four main works, as they are now (11-28).
 *
 * The first edition's records described the works as they were in the summer:
 * LUNAI with ten animal characters, WORM UP! as a worm's life story, LIMINAL
 * as its 2D prototype. All three have since become something else, and
 * CODETTA was not there at all. These four were written again from each
 * work's own newest material, read in its repository (read-only) on 11-28:
 *
 *   LUNAI      ~/LUNAI_REBUILT            docs/mochi16/FINAL16.md, docs/design/after, docs/release/launch-1201
 *   WORM UP!   ~/Projects/worm-up/experiments/wt_steam   steam/store, docs/steam, WORM_MOCHI_ART_BIBLE
 *   CODETTA    ~/Developer/CODETTA-Steam  docs/steam/STORE_PAGE.md, docs/v82
 *   LIMINAL    ~/Developer/liminal-godot  docs/FINAL_REBUILD_STATE.md, qa/lp4 · lp6
 *
 * Pictures: `keyArt` is the work's official poster (public/assets/images/artwork/<id>-poster-*),
 * `gallery[0]` its landscape key visual, and the rest are real screens of the latest
 * build (public/assets/images/works2/<id>/, scripts/works2_images.py). CODETTA's and
 * WORM UP!'s posters are the games' own pixel art; LUNAI's and LIMINAL's posters and key
 * visuals were made for promotion from the works' own renders and captures, and
 * `galleryNote` says so on the page — a key visual is never shown as a game screen.
 *
 * Nothing here gives away a twist, an ending or a late scene (CODETTA, LIMINAL), and
 * nothing is said that the work's own public material does not say.
 */
import type { ProjectConfig } from '@/types/project'

const poster = (id: string): string => `/assets/images/artwork/${id}-poster-full.webp`
const KO_NOTE = '포스터와 키 비주얼은 홍보용으로 따로 만든 그림이에요. ‘게임 화면’은 최신 빌드에서 찍은 실제 화면이에요.'
const EN_NOTE = 'The poster and the key visual are pictures made for promotion. The “game screens” are real captures of the latest build.'
const KO_NOTE_APP = '포스터와 키 비주얼은 홍보용으로 따로 만든 그림이에요. ‘앱 화면’은 최신 빌드에서 찍은 실제 화면이에요.'
const EN_NOTE_APP = 'The poster and the key visual are pictures made for promotion. The “app screens” are real captures of the latest build.'
const KO_NOTE_OWN = '포스터와 키 비주얼은 게임의 공식 도트 원화이고, ‘게임 화면’은 최신 빌드에서 찍은 실제 화면이에요.'
const EN_NOTE_OWN = 'The poster and the key visual are the game’s own official pixel art; the “game screens” are real captures of the latest build.'

export const WORKS_V2: readonly ProjectConfig[] = [
  {
    id: 'lunai',
    title: 'LUNAI',
    tagline: 'An emotion diary where a little companion dust grows beside your days.',
    taglineKo: '하루의 마음을 적으면, 반려먼지가 곁에서 함께 자랍니다.',
    kind: 'Emotion Diary App',
    genre: '감정일기 · 반려먼지',
    platforms: ['iOS'],
    releaseState: 'comingSoon',
    statusNote: 'iOS 출시를 준비하고 있어요. 날짜는 정해지면 알릴게요.',
    keyArt: poster('lunai'),
    accent: '#7967c3',
    links: [
      { label: 'SUPPORT', href: '/support.html' },
      { label: 'PRIVACY', href: '/privacy.html' },
    ],
    world: 'lunai',
    line: '감정일기와 반려먼지',
    about: [
      '오늘의 감정을 고르고, 있었던 일을 짧게 적습니다.',
      '그 기록은 짧은 노래가 되어, ‘기억’의 선반에 오르골처럼 하나씩 쌓입니다.',
      '별씨앗에서 태어난 반려먼지 한 마리가 작은 달 행성에서 함께 지내며, 아기에서 어른으로 자랍니다.',
      '행성을 꾸미고, 친구의 행성에 놀러 가고, 한 달과 한 해의 마음을 돌아봅니다.',
    ],
    core: [
      { title: '감정일기', text: '감정을 고르고 한 장면만 적어도 되는, 짧은 하루의 기록.' },
      { title: '반려먼지', text: '말랑한 모찌 같은 작은 친구. 돌보는 만큼 곁에서 자랍니다.' },
      { title: '기억의 선반', text: '일기로 만든 노래가 오르골과 스노볼이 되어 선반에 놓입니다.' },
    ],
    features: [
      '감정 고르기와 짧은 일기',
      '일기로 만드는 짧은 노래',
      '반려먼지 16종 · 아기에서 어른까지',
      '달 행성 꾸미기와 가구',
      '오르골 · 스노볼로 쌓이는 기억의 선반',
      '주간 · 월간 · 연간 돌아보기',
      '13개 언어',
    ],
    galleryNote: KO_NOTE_APP,
    gallery: [
      { name: 'keyvisual', w: 1920, h: 1080, caption: '키 비주얼 · 달 행성의 반려먼지들 (홍보용 그림)' },
      { name: 'home', w: 786, h: 1704, caption: '앱 화면 · 해 질 무렵의 달 행성' },
      { name: 'planet', w: 786, h: 1704, caption: '앱 화면 · 내 행성과 반려먼지' },
      { name: 'songs', w: 786, h: 1704, caption: '앱 화면 · 기억의 선반 ‘우리의 노래’' },
      { name: 'decorate', w: 786, h: 1704, caption: '앱 화면 · 행성 꾸미기' },
      { name: 'emotion', w: 786, h: 1704, caption: '앱 화면 · 마음 고르기' },
      { name: 'diary', w: 786, h: 1704, caption: '앱 화면 · 오늘의 이야기 적기' },
    ],
    en: {
      genre: 'Emotion diary · Companion dust',
      line: 'An emotion diary and a companion dust',
      statusNote: 'We are getting the iOS release ready. We will say the date once it is set.',
      about: [
        'Pick today’s feeling and write down, briefly, what happened.',
        'That entry becomes a short song, and the songs gather on the shelf of “Memories”, one by one, like music boxes.',
        'A companion dust, born from a star seed, lives with you on a tiny moon planet and grows from a baby into an adult.',
        'You decorate the planet, visit a friend’s planet, and look back over the feelings of a month and of a year.',
      ],
      core: [
        { title: 'Emotion diary', text: 'A short record of the day: pick a feeling, and one scene is enough.' },
        { title: 'Companion dust', text: 'A small friend, soft as a rice cake. It grows beside you as you care for it.' },
        { title: 'The shelf of memories', text: 'Songs made from your diary become music boxes and snow globes on a shelf.' },
      ],
      features: [
        'Picking a feeling and a short diary',
        'Short songs made from the diary',
        '16 kinds of companion dust · from baby to adult',
        'Decorating the moon planet, with furniture',
        'A shelf of memories that fills with music boxes and snow globes',
        'Weekly · monthly · yearly look-backs',
        '13 languages',
      ],
      galleryNote: EN_NOTE_APP,
      gallery: [
        'Key visual · the companion dusts on the moon planet (promotional picture)',
        'App screen · the moon planet at dusk',
        'App screen · my planet and my companion dust',
        'App screen · the shelf of memories, “Our songs”',
        'App screen · decorating the planet',
        'App screen · picking a feeling',
        'App screen · writing today’s story',
      ],
      links: ['SUPPORT', 'PRIVACY'],
    },
  },
  {
    id: 'wormup',
    title: 'WORM UP!',
    tagline: 'A slow country life for a little pink worm.',
    taglineKo: '분홍 지렁이 꿈틀이의 느린 시골 생활.',
    kind: 'Cozy Country Life Game',
    genre: '시골 생활 게임',
    platforms: ['PC · Mac (Steam)'],
    releaseState: 'inDevelopment',
    statusNote: 'Steam 출시를 준비하고 있어요. 출시일은 아직 정하지 않았어요.',
    keyArt: poster('wormup'),
    accent: '#d97686',
    links: [{ label: 'STEAM · 준비 중' }],
    world: 'wormup',
    line: '솔재마을 · 지렁이 꿈틀의 시골 생활',
    about: [
      '할머니가 살던 감나무집으로, 분홍 지렁이 꿈틀이가 이사를 옵니다.',
      '솔재마을의 작은 카페 ‘오선지’에서 일하고, 텃밭과 논을 돌보고, 집밥을 짓고, 냇가에서 낚시를 합니다.',
      '봄부터 겨울까지 계절이 흐르고, 김장 같은 마을의 일을 이웃들과 함께 치릅니다.',
      '버스를 타고 나가면 바다 마을 해온포구가 있습니다.',
    ],
    core: [
      { title: '카페 ‘오선지’', text: '마을 카페에서 일하며 이웃들을 만납니다.' },
      { title: '밭과 부엌', text: '심고, 거두고, 낚고, 그날의 집밥을 짓습니다.' },
      { title: '마을의 사계절', text: '계절마다 풍경과 할 일이 바뀌고, 마을 행사가 돌아옵니다.' },
    ],
    features: [
      '카페 ‘오선지’에서 일하기',
      '텃밭 · 논 농사와 낚시',
      '한국 집밥 요리',
      '사계절과 마을 행사',
      '동물 이웃들과의 이야기',
      '바다 마을 해온포구',
      '한국어 · 영어',
    ],
    galleryNote: KO_NOTE_OWN,
    gallery: [
      { name: 'keyvisual', w: 1920, h: 1080, caption: '키 비주얼 · 가을의 감나무집' },
      { name: 'cafe', w: 1920, h: 1080, caption: '게임 화면 · 카페 ‘오선지’' },
      { name: 'village-spring', w: 1920, h: 1080, caption: '게임 화면 · 봄의 솔재마을' },
      { name: 'kitchen', w: 1920, h: 1080, caption: '게임 화면 · 부엌에서 밥 짓기' },
      { name: 'paddy-summer', w: 1920, h: 1080, caption: '게임 화면 · 여름 논' },
      { name: 'stream', w: 1920, h: 1080, caption: '게임 화면 · 숲속 징검다리' },
      { name: 'harbor', w: 1920, h: 1080, caption: '게임 화면 · 해온포구' },
      { name: 'autumn', w: 1920, h: 1080, caption: '게임 화면 · 가을의 마을 어귀' },
      { name: 'home-night', w: 1920, h: 1080, caption: '게임 화면 · 집에서 보내는 밤' },
    ],
    en: {
      genre: 'Country life game',
      line: 'Soljae Village · the country life of Kkumteul the worm',
      statusNote: 'We are getting the Steam release ready. The date is not set yet.',
      about: [
        'Kkumteul, a little pink worm, moves into the house with the persimmon tree where Grandmother used to live.',
        'You work at Oseonji, the small café of Soljae Village, look after the garden and the paddy, cook home meals and fish by the stream.',
        'The seasons pass from spring to winter, and you take on the village’s work, like making kimchi for the winter, together with the neighbours.',
        'Take the bus out, and there is Haeon Harbour, a village by the sea.',
      ],
      core: [
        { title: 'Café Oseonji', text: 'Working at the village café is how you meet the neighbours.' },
        { title: 'The field and the kitchen', text: 'Plant, harvest, fish, and cook the meal of the day.' },
        { title: 'The village’s four seasons', text: 'Each season changes the view and the work, and the village’s events come round again.' },
      ],
      features: [
        'Working at Café Oseonji',
        'Garden and paddy farming, and fishing',
        'Korean home cooking',
        'Four seasons and village events',
        'Stories with the animal neighbours',
        'Haeon Harbour, the village by the sea',
        'Korean · English',
      ],
      galleryNote: EN_NOTE_OWN,
      gallery: [
        'Key visual · the persimmon-tree house in autumn',
        'Game screen · Café Oseonji',
        'Game screen · Soljae Village in spring',
        'Game screen · cooking in the kitchen',
        'Game screen · the paddy in summer',
        'Game screen · stepping stones in the forest',
        'Game screen · Haeon Harbour',
        'Game screen · the village entrance in autumn',
        'Game screen · a night at home',
      ],
      links: ['STEAM · IN PREPARATION'],
    },
  },
  {
    id: 'codetta',
    title: 'CODETTA',
    tagline: 'A pixel-art life adventure of letters across the sea.',
    taglineKo: '무인도에 밀려온 유리병 편지에, 답장을 씁니다.',
    kind: 'Pixel Art Life Adventure',
    genre: '픽셀 아트 생활 어드벤처',
    platforms: ['PC · Mac (Steam)'],
    releaseState: 'inDevelopment',
    statusNote: 'Steam 출시를 준비하고 있어요. 출시일은 아직 정하지 않았어요.',
    keyArt: poster('codetta'),
    accent: '#e07a5f',
    links: [{ label: 'STEAM · 준비 중' }],
    world: 'codetta',
    line: '바다 건너의 편지',
    about: [
      '관광선 여행 끝에, 이름 없는 작은 무인도에서 눈을 뜹니다.',
      '물가에 밀려온 유리병 속 편지에 답장을 쓰면서, 바다 건너 일곱 섬의 이웃들과 편지를 주고받게 됩니다.',
      '줍고, 낚고, 밭을 일구고, 집밥을 짓고, 뗏목으로 섬 사이를 건넙니다.',
      '사계절이 흐르고, 겨울에는 이웃들과 긴 식탁을 함께 차립니다.',
    ],
    core: [
      { title: '편지', text: '유리병과 우체통으로 편지를 보내고, 답장을 기다립니다.' },
      { title: '섬 생활', text: '채집과 낚시, 농사와 요리로 하루를 꾸립니다.' },
      { title: '항해와 이웃', text: '뗏목을 타고 다른 섬의 이웃을 만나러 갑니다.' },
    ],
    features: [
      '유리병과 우체통으로 주고받는 편지',
      '일곱 섬의 동물 이웃 — 모루 · 파루 · 오티 · 콩이 · 루나 · 해진 · 토리',
      '채집 · 낚시 · 농사 · 건설 · 한국 가정식 요리',
      '뗏목 항해',
      '사계절',
      '남 · 여 주인공 선택',
      '한국어 · 영어',
    ],
    galleryNote: KO_NOTE_OWN,
    gallery: [
      { name: 'keyvisual', w: 1920, h: 1080, caption: '키 비주얼 · 밤바다와 모닥불' },
      { name: 'island-spring', w: 1280, h: 720, caption: '게임 화면 · 봄의 섬' },
      { name: 'post', w: 1280, h: 720, caption: '게임 화면 · 우체부 파루' },
      { name: 'letter', w: 1280, h: 720, caption: '게임 화면 · 편지 읽기' },
      { name: 'campfire', w: 1280, h: 720, caption: '게임 화면 · 모닥불과 요리' },
      { name: 'fishing', w: 1280, h: 720, caption: '게임 화면 · 낚시' },
      { name: 'sailing', w: 1280, h: 720, caption: '게임 화면 · 뗏목 항해' },
      { name: 'winter', w: 1280, h: 720, caption: '게임 화면 · 겨울의 섬' },
    ],
    en: {
      genre: 'Pixel-art life adventure',
      line: 'Letters Across the Sea',
      statusNote: 'We are getting the Steam release ready. The date is not set yet.',
      about: [
        'At the end of a trip on a tour boat, you open your eyes on a small island with no name.',
        'Writing back to a letter in a bottle that washed ashore, you come to trade letters with the neighbours of seven islands across the sea.',
        'You gather, fish, work a field, cook home meals, and cross between the islands on a raft.',
        'The four seasons pass, and in winter you set a long table together with the neighbours.',
      ],
      core: [
        { title: 'Letters', text: 'Send letters by bottle and by postbox, and wait for the answers.' },
        { title: 'Island life', text: 'Gathering and fishing, farming and cooking make up the day.' },
        { title: 'Sailing and neighbours', text: 'Take the raft to meet the neighbours on the other islands.' },
      ],
      features: [
        'Letters sent and received by bottle and postbox',
        'Animal neighbours of seven islands — Moru · Paru · Oti · Kongi · Luna · Haejin · Tori',
        'Gathering · fishing · farming · building · Korean home cooking',
        'Sailing on a raft',
        'Four seasons',
        'A choice of two protagonists',
        'Korean · English',
      ],
      galleryNote: EN_NOTE_OWN,
      gallery: [
        'Key visual · the night sea and a campfire',
        'Game screen · the island in spring',
        'Game screen · Paru, the mail carrier',
        'Game screen · reading a letter',
        'Game screen · a campfire and cooking',
        'Game screen · fishing',
        'Game screen · sailing on the raft',
        'Game screen · the island in winter',
      ],
      links: ['STEAM · IN PREPARATION'],
    },
  },
  {
    id: 'liminal',
    title: 'LIMINAL 3D',
    tagline: 'A first-person 3D mystery between this world and the next.',
    taglineKo: '이승과 저승 사이, 경계관리국에서 기록의 틈을 조사한다.',
    kind: 'First-Person 3D Narrative Mystery',
    genre: '1인칭 3D 내러티브 미스터리',
    platforms: ['PC · Mac'],
    releaseState: 'inDevelopment',
    statusNote: '시즌 1 전체를 다듬고 있어요.',
    perspective: '1인칭',
    keyArt: poster('liminal'),
    accent: '#c4a36e',
    links: [],
    world: 'liminal',
    about: [
      '2036년 1월의 겨울밤, 평범한 귀갓길에서 의식을 잃은 ‘나’는 이승과 저승 사이의 경계관리국에서 눈을 뜹니다.',
      '안개 낀 한옥, 경계관리국. 돌아갈 방법을 찾을 때까지 직원들을 도와 손님들의 기록을 살핍니다.',
      '기록과 실제로 있었던 일 사이의 틈을, 그 사람이 지나온 공간을 직접 걸으며 조사합니다.',
      '익숙한 골목과 지하철이 어느새 낯선 곳으로 이어집니다.',
    ],
    core: [
      { title: '걷기와 조사', text: '손님이 지나온 공간을 1인칭으로 걸으며 단서를 찾습니다.' },
      { title: '기록 대조', text: '남은 기록과 본 것을 맞춰 보고, 어긋난 곳을 짚습니다.' },
      { title: '경계관리국', text: '사건 사이에는 관리국으로 돌아와 직원들과 지냅니다.' },
    ],
    features: [
      '시즌 1 · 프롤로그와 여섯 개의 에피소드, 그리고 마지막 밤',
      '1인칭으로 걷는 한국의 현재와 과거의 공간',
      '여섯 직원 — 해령 · 발쇠 · 담비 · 야연 · 설매 · 비향',
      '기록과 사실 사이의 틈을 찾는 조사',
      '빛과 소리로 쌓는 조용한 긴장',
    ],
    galleryNote: KO_NOTE,
    gallery: [
      { name: 'keyvisual', w: 1920, h: 1080, caption: '키 비주얼 · 횡단보도 끝의 대문 (홍보용 그림)' },
      { name: 'bureau-yard', w: 1280, h: 720, caption: '게임 화면 · 경계관리국 마당' },
      { name: 'gate', w: 1280, h: 720, caption: '게임 화면 · 경계의 대문' },
      { name: 'bridge', w: 1280, h: 720, caption: '게임 화면 · 횡단보도가 돌다리로 바뀌는 길' },
      { name: 'street', w: 1280, h: 720, caption: '게임 화면 · 밤의 큰길' },
      { name: 'subway', w: 1280, h: 720, caption: '게임 화면 · 지하철' },
      { name: 'counsel', w: 1280, h: 720, caption: '게임 화면 · 관리국 상담실' },
    ],
    en: {
      genre: 'First-person 3D narrative mystery',
      perspective: 'First person',
      statusNote: 'We are polishing the whole of Season 1.',
      about: [
        'On a winter night in January 2036, on an ordinary walk home, “I” lose consciousness and open my eyes at the Boundary Bureau, between this world and the next.',
        'The Boundary Bureau, a hanok in the fog. Until a way back is found, you help its staff and look through the records of its guests.',
        'You search the gaps between a record and what really happened by walking the places that person passed through.',
        'A familiar alley and a subway lead on, before you notice, into somewhere strange.',
      ],
      core: [
        { title: 'Walking and searching', text: 'Walk the places a guest passed through, in first person, and look for clues.' },
        { title: 'Checking the record', text: 'Set what is on record against what you saw, and point to where they part.' },
        { title: 'The Boundary Bureau', text: 'Between cases you return to the Bureau and spend time with its staff.' },
      ],
      features: [
        'Season 1 · a prologue, six episodes and a last night',
        'Korean places of the present and the past, walked in first person',
        'Six staff — Haeryeong · Balsoe · Dambi · Yayeon · Seolmae · Bihyang',
        'Investigation that looks for the gap between record and fact',
        'A quiet tension built from light and sound',
      ],
      galleryNote: EN_NOTE,
      gallery: [
        'Key visual · the gate at the end of the crosswalk (promotional picture)',
        'Game screen · the yard of the Boundary Bureau',
        'Game screen · the gate of the boundary',
        'Game screen · where the crosswalk turns into a stone bridge',
        'Game screen · the main road at night',
        'Game screen · the subway',
        'Game screen · the Bureau’s counselling room',
      ],
      links: [],
    },
  },
] as const

/** The works whose pictures are the 11-28 set (public/assets/images/works2/<id>/). */
export const WORKS2_PICTURES: ReadonlySet<string> = new Set(WORKS_V2.map((p) => p.id))
