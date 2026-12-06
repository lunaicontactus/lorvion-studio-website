/**
 * Writes text only when it differs from what is there. For anything written every frame (a
 * score, the seconds left, a combo): writing the same text again still makes the browser lay out
 * and repaint it. 12-06, CI's macOS runner (no GPU, the iPhone 13's 3× screen): the rhythm screen
 * ran at ~38 fps rewriting four unchanged numbers every frame, ~58 fps without.
 */
export function setText(el: Element | null | undefined, text: string): void {
  if (el && el.textContent !== text) el.textContent = text
}
