import { HEAD_TOPS } from '@/season/headTops'

const FRAME = /crew-mochi\/([a-z]+)\/([a-z]+)\/([a-z]+)\/[a-z_]+_(\d+)\.webp/

/**
 * Where the head is in the crew frame at `src`, in thousandths of the frame
 * (x across, y down); null for a picture that is not one of the crew's frames.
 */
export function headTopFor(src: string): readonly [number, number] | null {
  const m = FRAME.exec(src)
  if (!m) return null
  return HEAD_TOPS[`${m[1]}/${m[2]}/${m[3]}`]?.[Number(m[4]) - 1] ?? null
}
