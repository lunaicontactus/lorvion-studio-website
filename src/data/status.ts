/**
 * The minihompy's "TODAY IS.." — the studio's own mood and status line
 * (EUNGARAGE 2.0, PART 2). Written by the studio, dated, and shown as it is:
 * nothing here is generated or rotated, so it only changes when someone
 * edits this file (later: the admin page, once the server is connected).
 */
export interface StudioStatus {
  /** One of the minihompy moods. */
  readonly mood: 'happy' | 'busy' | 'excited' | 'sleepy' | 'calm'
  readonly message: string
  readonly messageEn: string
  /** YYYY-MM-DD, Asia/Seoul. */
  readonly date: string
}

export const MOODS: Readonly<Record<StudioStatus['mood'], { readonly emoji: string; readonly label: string; readonly labelEn: string }>> = {
  happy: { emoji: '😊', label: '행복', labelEn: 'Happy' },
  busy: { emoji: '🔧', label: '작업 중', labelEn: 'Busy' },
  excited: { emoji: '✨', label: '설렘', labelEn: 'Excited' },
  sleepy: { emoji: '😪', label: '졸림', labelEn: 'Sleepy' },
  calm: { emoji: '🌙', label: '평온', labelEn: 'Calm' },
}

export const STATUS: StudioStatus = {
  mood: 'busy',
  message: '새 차고 그림을 준비하고 있어요. 크루들은 오늘도 작업 중!',
  messageEn: 'Getting ready to paint the new garage. The crew is hard at work today!',
  date: '2026-11-19',
}
