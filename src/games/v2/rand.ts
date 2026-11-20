/**
 * Small, pure helpers for the arcade's rounds (EUNGARAGE 2.0): a seed in,
 * the same round out, so every rule can be argued with in a unit test.
 */
export type Random = () => number

/** A copy, shuffled (Fisher–Yates). */
export function shuffled<T>(items: readonly T[], random: Random): T[] {
  const a = [...items]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[a[i], a[j]] = [a[j]!, a[i]!]
  }
  return a
}

/** One of them. */
export function pickOne<T>(items: readonly T[], random: Random): T {
  return items[Math.min(items.length - 1, Math.floor(random() * items.length))]!
}

/** A seed from `?<name>=<n>` (the tests' way of playing a known round), or none. */
export function seedFrom(name: string): number | null {
  try {
    const n = Number(new URLSearchParams(location.search).get(name))
    return Number.isFinite(n) && n > 0 ? n : null
  } catch {
    return null
  }
}
