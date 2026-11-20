/**
 * Server-edited content (notices, diary, photos …) — placeholder until the
 * backend branch lands: returns nothing, so every page shows its built-in data.
 */
import type { Photo } from '@/data/photos'

export async function fetchPhotos(): Promise<Photo[]> {
  return []
}
