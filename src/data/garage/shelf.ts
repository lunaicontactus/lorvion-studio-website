/**
 * THE ARCHIVE CABINET — what is on the shelf, and what is in its drawers.
 *
 * Not a cabinet of pretty things. Everything on it came out of the studio's
 * own work: the top shelf is WORM UP! (its first life, the mobile runner — kept
 * as what it was since the Steam game took its place), the middle is LIMINAL and LUNAI, the
 * bottom is RUBATO and LUMIORA, and the two drawers are the working records —
 * the tools and drafts, and the printed photos of the work. The cabinet is the
 * studio's own painting of it (garage/archive_cabinet.webp, cut out of the
 * reference delivered 2026-09-19), so every object is already drawn; this file
 * says where each one is and what it is.
 *
 * `box` is where the object is drawn, as a fraction of the cut-out — measured
 * off the reference with a 50 px grid. What each note says is what the
 * project itself says (src/data/projects.ts) or what can be seen in the room;
 * nothing is invented about a project.
 */
import type { Frac } from '@/data/props'
import { L } from '@/systems/i18n'

export type CabinetShelf = 'top' | 'middle' | 'bottom' | 'drawer'

export interface CabinetItem {
  readonly id: string
  readonly shelf: CabinetShelf
  /** The work it came from. Drawers belong to the studio, not one work. */
  readonly projectId?: string
  readonly box: Frac
  readonly title: string
  readonly note: string
}

export const CABINET_ITEMS: readonly CabinetItem[] = [
  // The top shelf: WORM UP!, the climb.
  {
    id: 'wormup-plush', shelf: 'top', projectId: 'wormup',
    box: { x: 0.259, y: 0.192, w: 0.17, h: 0.137 },
    title: L('두건 쓴 지렁이', 'A worm in a hood'),
    note: L('WORM UP!의 주인공, 게임 속 꾸미기에 있는 닌자 두건 차림. 제일 높은 칸은 오르는 게임의 자리다.', 'The hero of WORM UP!, in the ninja hood from the game’s dress-up. The highest shelf belongs to the climbing game.'),
  },
  {
    id: 'wormup-crown', shelf: 'top', projectId: 'wormup',
    box: { x: 0.443, y: 0.255, w: 0.121, h: 0.076 },
    title: L('아주 작은 왕관', 'A very small crown'),
    note: L('WORM UP!이 산을 오르는 러너였던 시절, 꾸미기 상점에 있던 왕관. 그때의 짐과 함께 올려 두었다.', 'The crown from the dress-up shop, back when WORM UP! was a runner that climbed a mountain. Put up here with the rest of the kit from those days.'),
  },
  {
    id: 'wormup-gear', shelf: 'top', projectId: 'wormup',
    box: { x: 0.569, y: 0.181, w: 0.219, h: 0.15 },
    title: L('산길 팻말과 등반 장비', 'Trail sign and climbing gear'),
    note: L('배낭, 곡괭이, 위를 가리키는 팻말. WORM UP!이 모바일 러너였던 첫 모습의 짐. 지금의 WORM UP!은 지렁이의 삶을 따라가는 이야기다.', 'A backpack, a pickaxe, a sign pointing up: the kit from WORM UP!’s first life as a mobile runner. Today’s WORM UP! is a story that follows a worm’s life.'),
  },
  // The middle shelf: LIMINAL, and LUNAI.
  {
    id: 'liminal-book', shelf: 'middle', projectId: 'liminal',
    box: { x: 0.265, y: 0.368, w: 0.163, h: 0.163 },
    title: L('밤의 기록부', 'The night register'),
    note: L('문 앞에 선 사람이 그려진 표지. 조용한 사무실, 어딘가 어긋난 기록 — LIMINAL.', 'A cover showing someone standing at a door. A quiet office, records that are somehow off — LIMINAL.'),
  },
  {
    id: 'liminal-notes', shelf: 'middle', projectId: 'liminal',
    box: { x: 0.43, y: 0.376, w: 0.065, h: 0.155 },
    title: L('어긋난 서류', 'Papers that do not add up'),
    note: L('LIMINAL은 서류가 틀린 조용한 사무실의 이야기다. 맞지 않는 곳마다 표시를 해 둔 사본.', 'LIMINAL is the story of a quiet office where the paperwork is wrong. A copy with every place that does not match marked.'),
  },
  {
    id: 'liminal-lantern', shelf: 'middle', projectId: 'liminal',
    box: { x: 0.497, y: 0.39, w: 0.088, h: 0.142 },
    title: L('다리의 등불', 'The lantern on the bridge'),
    note: L('LIMINAL 포스터 속 다리 난간에 켜져 있던 등불. PC로 만드는 서사 미스터리.', 'The lantern lit on the bridge railing in the LIMINAL poster. A narrative mystery being made for PC.'),
  },
  {
    id: 'lunai-diary', shelf: 'middle', projectId: 'lunai',
    box: { x: 0.588, y: 0.378, w: 0.134, h: 0.152 },
    title: L('달 표지 일기장', 'A diary with a moon on the cover'),
    note: L('LUNAI는 감정 일기다. 감정을 음악으로, 이야기를 노래로.', 'LUNAI is an emotion diary. Feelings into music, stories into songs.'),
  },
  {
    id: 'lunai-jar', shelf: 'middle', projectId: 'lunai',
    box: { x: 0.724, y: 0.419, w: 0.071, h: 0.112 },
    title: L('별을 담은 병', 'A jar of stars'),
    note: L('LUNAI 포스터의 밤하늘에서 떨어진 별을 모아 둔 병.', 'A jar of the stars that fell from the night sky of the LUNAI poster.'),
  },
  // The bottom shelf: RUBATO, and LUMIORA.
  {
    id: 'rubato-score', shelf: 'bottom', projectId: 'rubato',
    box: { x: 0.193, y: 0.568, w: 0.153, h: 0.16 },
    title: L('RUBATO 악보', 'RUBATO score'),
    note: L('1791년, 빈. 비주얼 노벨 RUBATO의 악보. 아직 출시 전이다.', 'Vienna, 1791. A score from the visual novel RUBATO. Not out yet.'),
  },
  {
    id: 'rubato-metronome', shelf: 'bottom', projectId: 'rubato',
    box: { x: 0.346, y: 0.593, w: 0.103, h: 0.134 },
    title: L('메트로놈', 'Metronome'),
    note: L('RUBATO — 박자를 잠깐 늦췄다가 당기는 연주를 이르는 말. 이 메트로놈은 모른 척한다.', 'RUBATO — the word for playing that holds the beat back a moment, then pulls it forward. This metronome pretends not to know.'),
  },
  {
    id: 'lumiora-musicbox', shelf: 'bottom', projectId: 'lumiora',
    box: { x: 0.449, y: 0.578, w: 0.187, h: 0.089 },
    title: L('작은 피아노 오르골', 'A little piano music box'),
    note: L('클래식이 배경음악이 아니라 세계의 물리법칙이 되는 곳 — LUMIORA의 음악 상자.', 'Where classical music is not the soundtrack but the world’s laws of physics — LUMIORA’s music box.'),
  },
  {
    id: 'rubato-ticket', shelf: 'bottom', projectId: 'rubato',
    box: { x: 0.527, y: 0.667, w: 0.156, h: 0.061 },
    title: L('오페라 입장권', 'Opera ticket'),
    note: L('RUBATO의 오페라 극장. 텔레비전 위 액자에 걸린 그림이 그 극장이다.', 'RUBATO’s opera house. The picture in the frame above the television is that very house.'),
  },
  // The drawers: the studio's working records.
  {
    id: 'drawer-tools', shelf: 'drawer',
    box: { x: 0.153, y: 0.759, w: 0.327, h: 0.195 },
    title: L('초안과 도구', 'Drafts and tools'),
    note: L('두루마리 초안, 렌치, 실타래, 스케치. 작업대에 오르기 전의 것들.', 'Rolled-up drafts, a wrench, a spool of thread, sketches. Things from before they reach the workbench.'),
  },
  {
    id: 'drawer-records', shelf: 'drawer',
    box: { x: 0.501, y: 0.759, w: 0.349, h: 0.195 },
    title: L('인화한 작업 사진', 'Printed work photos'),
    note: L('작업대에서 찍은 기록을 인화해 둔 서랍. 날짜와 커밋이 뒤에 적혀 있다.', 'A drawer of prints of the records taken at the workbench. The date and commit are written on the back.'),
  },
]
