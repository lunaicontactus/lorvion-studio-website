"""A middle size of each work's picture, for cards on dense screens (EUNGARAGE, 12-26).

The wall print (<id>-wall.webp, 360 px across for a poster) is right for the
room's wall, but the photo album and the press page show the same picture in a
card, and on a 2x or 3x screen that card wants more pixels than the wall print
has. The full picture is too heavy for a grid of cards. This writes

  <id>-card.webp   long edge 1080, from <id>-full.webp — scaled down only

so a card can ask for it with `srcset` where the screen is dense.

    python3 scripts/artwork_cards.py            # write
    python3 scripts/artwork_cards.py --check    # every card is there and is its full picture's shape
"""
from __future__ import annotations

import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
ART = ROOT / 'public/assets/images/artwork'
EDGE = 1080


def card_size(w: int, h: int) -> tuple[int, int]:
    k = min(1.0, EDGE / max(w, h))
    return round(w * k), round(h * k)


def main() -> None:
    check = '--check' in sys.argv
    bad = 0
    for full in sorted(ART.glob('*-full.webp')):
        card = full.with_name(full.name.replace('-full.webp', '-card.webp'))
        im = Image.open(full)
        size = card_size(*im.size)
        if check:
            ok = card.exists() and Image.open(card).size == size
            bad += 0 if ok else 1
            print(f'{card.name}  {"ok" if ok else "MISSING or the wrong size"}')
            continue
        im.convert('RGB').resize(size, Image.LANCZOS).save(card, 'WEBP', quality=84, method=6)
        print(f'{card.name}  {size[0]}x{size[1]}  {card.stat().st_size // 1024} KB')
    sys.exit(1 if bad else 0)


if __name__ == '__main__':
    main()
