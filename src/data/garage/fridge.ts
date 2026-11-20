/**
 * CREW LIFE — 오늘의 냉장고.
 *
 * What is in the fridge is decided by the date: the same visitor opening it
 * twice today finds the same shelves, and tomorrow is a different shop. The
 * pictures are the week's shopping from outside the shutter and the garage's
 * own half-finished cup.
 */
import type { DiscoveryEntry } from '@/systems/discovery'
import { L } from '@/systems/i18n'

const A = '/assets/images/alley'
const G = '/assets/images/garage'

type Item = Omit<DiscoveryEntry, 'category' | 'cooldown' | 'oncePerSession'>

const FOOD: readonly Item[] = [
  { id: 'eggs', title: L('계란', 'Eggs'), description: L('서른 개였는데.', 'There were thirty.'), asset: `${A}/alley_prop_eggs.webp`, weight: 3, rarity: 'common' },
  { id: 'cup-ramen', title: L('컵라면', 'Cup noodles'), description: L('냉장고에 왜 컵라면이 있지? 아무도 묻지 않는다.', 'Why are there cup noodles in the fridge? Nobody asks.'), asset: `${A}/alley_prop_cup_ramen.webp`, weight: 3, rarity: 'common' },
  { id: 'ramen-open', title: L('먹던 컵라면', 'Half-eaten cup noodles'), description: L('누가 먹다 말았다. 아직 따뜻하다.', 'Someone stopped halfway. Still warm.'), asset: `${G}/prop_cup_ramen_open.webp`, weight: 2, rarity: 'common' },
  { id: 'water', title: L('생수', 'Bottled water'), description: L('제일 안쪽에 한 병. 제일 차갑다.', 'One bottle, right at the back. The coldest one.'), asset: `${A}/alley_prop_water_pack.webp`, weight: 2, rarity: 'common' },
  { id: 'cola', title: L('제로콜라', 'Zero Cola'), description: L('먹지 말라고 붙여놨다. 한 캔 줄었다.', 'A note says not to drink it. One can is gone.'), asset: `${A}/alley_prop_zero_cola.webp`, weight: 2, rarity: 'common' },
  { id: 'drink', title: L('음료', 'A drink'), description: L('얼음은 진작 녹았다.', 'The ice melted long ago.'), asset: `${G}/prop_drink_cup.webp`, weight: 2, rarity: 'common' },
  { id: 'packet-ramen', title: L('봉지라면', 'Instant noodles'), description: L('냉동실에 들어가 있다. 이유는 모른다.', 'In the freezer. Nobody knows why.'), asset: `${A}/alley_prop_packet_ramen.webp`, weight: 1, rarity: 'uncommon' },
  { id: 'side-dish', title: L('반찬통', 'Side-dish tub'), description: L('뚜껑에 이름이 없다. 전쟁의 시작.', 'No name on the lid. This is how wars start.'), asset: null, weight: 2, rarity: 'common' },
  { id: 'yogurt', title: L('요거트', 'Yoghurt'), description: L('유통기한 오늘. 용기 있는 자 먼저.', 'Best before: today. The brave go first.'), asset: null, weight: 1, rarity: 'uncommon' },
]

const MEMOS: readonly Item[] = [
  { id: 'memo-eggs', owner: 'poko', title: L('메모', 'Note'), description: L('내 계란 먹지 마시오. — POKO', 'Do not eat my eggs. — POKO'), asset: null, weight: 3, rarity: 'common' },
  { id: 'memo-cola', owner: 'momo', title: L('메모', 'Note'), description: L('콜라는 나눠 먹는 것. 한 모금씩. — MOMO', 'Cola is for sharing. One sip each. — MOMO'), asset: null, weight: 2, rarity: 'common' },
  { id: 'memo-door', owner: 'ruki', title: L('메모', 'Note'), description: L('문 꼭 닫기. 어제 또 열려 있었음. — RUKI', 'Close the door properly. It was left open again yesterday. — RUKI'), asset: null, weight: 2, rarity: 'common' },
  { id: 'memo-tomorrow', owner: 'nunu', title: L('메모', 'Note'), description: L('내일 뭐 먹지. — NUNU', 'What do we eat tomorrow. — NUNU'), asset: null, weight: 2, rarity: 'common' },
  { id: 'memo-cheese', owner: 'yomi', title: L('메모', 'Note'), description: L('치즈는 YOMI가 먹었음. — 익명', 'YOMI ate the cheese. — Anonymous'), asset: null, weight: 1, rarity: 'uncommon' },
]

export const FRIDGE_FOOD: readonly DiscoveryEntry[] = FOOD.map((i) => ({ ...i, category: 'fridge', cooldown: 0, oncePerSession: false }))
export const FRIDGE_MEMOS: readonly DiscoveryEntry[] = MEMOS.map((i) => ({ ...i, id: i.id, category: 'fridge', cooldown: 0, oncePerSession: false }))

/** How many things are on the shelves today. */
export const FRIDGE_SHOWN = 5

/** Today's key, local time. The fridge restocks at midnight. */
export function fridgeDay(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
