/**
 * RANDOM DELIVERY — what came in the box by the door.
 *
 * Not the parcel mini-game (that sorts parcels, outside). This is one box,
 * opened, with one thing in it. Pictures are the real cut-outs of the same
 * week's shopping that is stacked outside the shutter, or of the garage's own
 * props, where the content is that thing.
 */
import type { DiscoveryEntry } from '@/systems/discovery'
import { L } from '@/systems/i18n'

const A = '/assets/images/alley'
const G = '/assets/images/garage'

type Item = Omit<DiscoveryEntry, 'category' | 'cooldown' | 'oncePerSession'> & Partial<Pick<DiscoveryEntry, 'cooldown' | 'oncePerSession'>>

const ITEMS: readonly Item[] = [
  { id: 'cup-ramen-bundle', title: L('컵라면 묶음', 'A bundle of cup noodles'), description: L('스물네 개. 다음 주까지 버틸 계획이었다.', 'Twenty-four. The plan was to make them last until next week.'), asset: `${A}/alley_prop_cup_ramen.webp`, weight: 3, rarity: 'common' },
  { id: 'eggs', title: L('계란 한 판', 'A tray of eggs'), description: L('서른 개. 상자를 열었는데 벌써 스물아홉 개다.', 'Thirty. The box has only just been opened and there are already twenty-nine.'), asset: `${A}/alley_prop_eggs.webp`, weight: 3, rarity: 'common' },
  { id: 'packet-ramen', title: L('봉지라면', 'Instant noodles'), description: L('컵라면이 떨어질 때를 대비한 비상식량.', 'Emergency rations, for when the cup noodles run out.'), asset: `${A}/alley_prop_packet_ramen.webp`, weight: 2, rarity: 'common' },
  { id: 'water-pack', title: L('생수 한 묶음', 'A pack of bottled water'), description: L('누가 또 시켰다. 냉장고 옆에 벌써 두 묶음 있다.', 'Someone ordered it again. There are already two packs by the fridge.'), asset: `${A}/alley_prop_water_pack.webp`, weight: 2, rarity: 'common' },
  { id: 'zero-cola', title: L('제로콜라', 'Zero Cola'), description: L('박스에 이름이 적혀 있다. 이름이 다섯 개다.', 'There is a name written on the box. Five names.'), asset: `${A}/alley_prop_zero_cola.webp`, weight: 2, rarity: 'common' },
  { id: 'ruki-parts', owner: 'ruki', title: L('RUKI 공구 부품', 'RUKI’s tool parts'), description: L('주문한 적 없는데 딱 필요한 만큼 왔다.', 'Nobody ordered them, yet exactly as many as needed arrived.'), asset: `${G}/prop_parts_tray.webp`, weight: 2, rarity: 'common' },
  { id: 'gear', owner: 'ruki', title: L('기어 한 개', 'One gear'), description: L('상자에 기어 하나만 들어 있다. 포장은 아주 튼튼하다.', 'Just one gear in the box. The packing is very sturdy.'), asset: `${G}/prop_gear.webp`, weight: 2, rarity: 'common' },
  { id: 'market-bag', title: L('장바구니', 'A shopping bag'), description: L('시장에서 온 것 같다. 파가 삐져나와 있다.', 'It seems to have come from the market. A spring onion is poking out.'), asset: `${A}/alley_prop_bag.webp`, weight: 2, rarity: 'common' },
  { id: 'rubber-duck', title: L('고무오리', 'A rubber duck'), description: L('누가 시켰는지 아무도 모른다. 이름은 벌써 정해졌다.', 'Nobody knows who ordered it. It already has a name.'), asset: null, weight: 2, rarity: 'common' },
  { id: 'lens-cloth', owner: 'poko', title: L('안경닦이', 'Lens cloths'), description: L('POKO 앞으로 온 택배. 열두 장이다.', 'A parcel addressed to POKO. Twelve of them.'), asset: null, weight: 2, rarity: 'common' },
  { id: 'empty-box', owner: 'nunu', title: L('빈 상자', 'An empty box'), description: L('진짜 비어 있다. NUNU가 벌써 들어가 앉았다.', 'Really empty. NUNU is already sitting in it.'), asset: `${G}/prop_parcel_open.webp`, weight: 2, rarity: 'common' },
  { id: 'usb', owner: 'momo', title: L('USB 하나', 'One USB stick'), description: L("라벨: '진짜_최종_최종2'.", 'Label: “real_final_final2”.'), asset: null, weight: 2, rarity: 'uncommon' },
  { id: 'odd-memo', title: L('이상한 메모', 'A strange note'), description: L("'문 옆을 잘 볼 것.' 보낸 사람 칸은 비어 있다.", '“Look closely beside the door.” The sender’s line is blank.'), asset: null, weight: 1, rarity: 'uncommon' },
  { id: 'stardust', title: L('반짝이는 봉투', 'A sparkly envelope'), description: L('열자마자 뭔가 반짝이고 사라졌다. 상자만 조금 따뜻하다.', 'The moment it opened, something sparkled and was gone. Only the box is a little warm.'), asset: null, weight: 1, rarity: 'rare', oncePerSession: true },
]

export const PARCEL_ENTRIES: readonly DiscoveryEntry[] = ITEMS.map((i) => ({
  cooldown: 0, oncePerSession: false, ...i, category: 'parcel',
}))
