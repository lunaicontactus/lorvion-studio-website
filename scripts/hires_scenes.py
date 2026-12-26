"""The four studio pictures at screen size for dense displays (EUNGARAGE, 12-26).

The user's originals are 1672x941 / 941x1672 / 1448x1086. On a 2x desktop or a
3x phone the loading picture, the crew page's group picture and the studio
page's workshop are drawn larger than that, so they looked soft. On 12-26 the
user had the same four pictures drawn again, larger, with ElevenLabs (the
picture itself as the reference; ledger in assets/brand-v2/art_ledger.jsonl)
and approved them after seeing before and after.

From each large drawing (assets/brand-v2/source/hires_1226/<name>_master.webp:
the generated picture cut at the centre to the original's proportions, kept at
quality 95; the workshop's whiteboard has its last line taken from a second
drawing, because the first one spelled it "Gorage") this writes three sizes — scaled
down only. At each size the mouth areas listed in scripts/muzzle_art.json go
through the same fill as every other picture (muzzle_fill.fill_box, boxes and
radius scaled to that size): the new drawings came back with the area
round 루키's mouth 3 to 4 levels lighter than the body, which the check counts
as a patch.

  <name>_sm.webp   820 px wide, as before
  <name>.webp      the original's own size, as before
  <name>_xl.webp   for dense screens

    python3 scripts/hires_scenes.py
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
from PIL import Image

from muzzle_fill import fill_box

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'assets/brand-v2/source/hires_1226'
OUT = ROOT / 'public/assets/images/crew-art'

# name: (the original's size, the large size's width)
SCENES = {
    'loading': ((1672, 941), 3200),
    'mobile': ((941, 1672), 1620),
    'group_studio': ((1448, 1086), 2000),
    'workspace': ((1672, 941), 2000),
}


def main() -> None:
    boxes = json.loads((ROOT / 'scripts/muzzle_art.json').read_text())
    for name, ((w, h), xl) in SCENES.items():
        big = Image.open(SRC / f'{name}_master.webp').convert('RGB')
        assert abs(big.width / big.height - w / h) < 0.002, name
        assert big.width >= xl, name
        sizes = {'_sm': (820, round(820 * h / w)), '': (w, h), '_xl': (xl, round(xl * h / w))}
        for suffix, size in sizes.items():
            path = OUT / f'{name}{suffix}.webp'
            arr = np.asarray(big.resize(size, Image.LANCZOS).convert('RGBA'))
            k = size[0] / w
            for c in boxes[f'crew-art/{name}.webp']:
                box = tuple(round(v * k) for v in c['box'])
                arr, _ = fill_box(arr, box, c.get('scale', 1.0) * k, above=c['who'] != 'ruki')
            Image.fromarray(arr).convert('RGB').save(path, 'WEBP', quality=82 if suffix == '_xl' else 86, method=6)
            print(f'{path.name}  {size[0]}x{size[1]}  {path.stat().st_size // 1024} KB')


if __name__ == '__main__':
    main()
