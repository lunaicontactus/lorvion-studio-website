/**
 * NIGHT RADIO — the garage's audio hub.
 *
 * Four stations, each tuned to something that really exists:
 *   88.1 GARAGE     the garage's own music (the user's Garage track)
 *   91.7 NIGHT      a slow night track (ambient.m4a — the name is old: the
 *                   file is tonal music, not room tone, and is on the MUSIC
 *                   bus like every station; PHASE F audit)
 *   96.4 DOKKA NEWS headlines, read off the dial, over a quiet static bed
 *   103.2 STATIC    static
 * No station plays anything that was not delivered. The mute switch on the
 * radio is the site's mute switch.
 */
import type { DiscoveryEntry } from '@/systems/discovery'
import { L } from '@/systems/i18n'

export type StationId = 'garage' | 'night' | 'news' | 'static'

export interface Station {
  readonly id: StationId
  readonly freq: string
  readonly name: string
  /** A looping track, or null for a talk station. */
  readonly track: string | null
  readonly volume: number
}

export const STATIONS: readonly Station[] = [
  { id: 'garage', freq: '88.1', name: 'GARAGE', track: '/assets/audio/music/garage.m4a', volume: 0.34 },
  { id: 'night', freq: '91.7', name: 'NIGHT', track: '/assets/audio/ambient.m4a', volume: 0.38 },
  // The static is the studio's own two-second clip, tiled into a seamless
  // bed (scripts/static_bed.py): looped raw, a two-second burst restarting
  // every two seconds sounded like the set being switched on again and again.
  { id: 'news', freq: '96.4', name: 'GARAGE NEWS', track: '/assets/audio/sfx/radio_static_bed.m4a', volume: 0.08 },
  // 0.15, from 0.2 (PHASE F): broadband noise at 0.2 measured louder than any
  // song on the dial, and static should not be the loudest thing the radio does.
  { id: 'static', freq: '103.2', name: 'STATIC', track: '/assets/audio/sfx/radio_static_bed.m4a', volume: 0.15 },
]

type Item = Omit<DiscoveryEntry, 'category' | 'cooldown' | 'oncePerSession' | 'asset'>

const SEGMENTS: readonly Item[] = [
  { id: 'radio-letter', title: L('사연', 'A letter'), description: L("RUKI 님이 보낸 사연입니다. '제 렌치를 찾습니다. 지금 손에 들고 있습니다.'", 'A letter from RUKI. “I am looking for my wrench. I am holding it right now.”'), weight: 3, rarity: 'common' },
  { id: 'radio-request', title: L('신청곡', 'Requests'), description: L('오늘 신청곡은 없습니다. 다들 자고 있습니다.', 'No requests tonight. Everyone is asleep.'), weight: 2, rarity: 'common' },
  { id: 'radio-traffic', title: L('교통', 'Traffic'), description: L('골목 셔터 앞, 택배 상자로 약간의 정체가 있습니다.', 'Some congestion in front of the shutter in the alley, due to parcel boxes.'), weight: 2, rarity: 'common' },
  { id: 'radio-weather', title: L('날씨', 'Weather'), description: L('창밖은 맑음. 달이 밝아서 NUNU가 커튼을 쳤습니다.', 'Clear outside the window. The moon is so bright that NUNU drew the curtains.'), weight: 2, rarity: 'common' },
  { id: 'radio-ad', title: L('광고', 'Advert'), description: L('안경닦이 열두 장 한 세트. POKO 부장님도 쓰는 그 제품.', 'Lens cloths, a set of twelve. The very ones Manager POKO uses.'), weight: 2, rarity: 'common' },
  { id: 'radio-outside', title: L('속보', 'Breaking news'), description: L('차고 밖 오솔길에서 작은 불빛이 움직였다는 소식입니다.', 'Word is that a small light was seen moving on the path outside the garage.'), weight: 1, rarity: 'rare' },
]

export const RADIO_ENTRIES: readonly DiscoveryEntry[] = SEGMENTS.map((n) => ({
  ...n, category: 'radio', asset: null, cooldown: 0, oncePerSession: false,
}))
