"""Finish an ElevenLabs sound for the site (no cost, local).

    python3 scripts/sfx_finish.py <id> [--peak -3] [--rms -24] [--loop] [--max 4.0]

Reads assets/sfx-src/<id>.pcm (44.1 kHz, 16-bit, interleaved stereo), and:
  - trims leading/trailing near-silence (a one-shot starts when it sounds),
  - caps the length (--max seconds) so nothing drags,
  - levels it: peak at most --peak dBFS and loudness (RMS) near --rms dBFS, so
    no effect jumps out louder than the others (the site's own per-file trims
    in src/systems/audio.ts then fine-tune),
  - short fades (5 ms in, 40 ms out; loops get matching 30 ms edges),
  - writes a 16-bit WAV and encodes AAC .m4a with macOS afconvert into
    public/assets/audio/sfx/<id>.m4a (ambience loops go to ../ambience/).
Prints the duration, peak and RMS it ended at.
"""
from __future__ import annotations

import argparse
import subprocess
import wave
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'assets/sfx-src'
OUT = ROOT / 'public/assets/audio/sfx'
AMB = ROOT / 'public/assets/audio/ambience'
SR = 44100


def db(x: float) -> float:
    return 20 * np.log10(max(x, 1e-9))


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument('id')
    ap.add_argument('--peak', type=float, default=-3.0)
    ap.add_argument('--rms', type=float, default=-24.0)
    ap.add_argument('--loop', action='store_true')
    ap.add_argument('--ambience', action='store_true')
    ap.add_argument('--max', type=float, default=4.0)
    a = ap.parse_args()

    raw = np.frombuffer((SRC / f'{a.id}.pcm').read_bytes(), dtype='<i2').astype(np.float64) / 32768.0
    # The API's pcm_44100 for sound effects is interleaved STEREO (11-26:
    # a 1.2 s request came back as 2.4 s of "mono", left/right correlating
    # 0.78 against 0.62 across frames). Mono for the site: the average.
    x = raw[: len(raw) // 2 * 2].reshape(-1, 2).mean(axis=1)
    if not a.loop:
        env = np.abs(x)
        thr = max(env.max() * 0.02, 10 ** (-60 / 20))
        idx = np.nonzero(env > thr)[0]
        if len(idx):
            x = x[max(0, idx[0] - int(0.004 * SR)):min(len(x), idx[-1] + int(0.08 * SR))]
    x = x[:int(a.max * SR)]
    # Level: RMS toward the target, but never let the peak pass its ceiling.
    rms = float(np.sqrt(np.mean(x ** 2))) or 1e-9
    g = 10 ** ((a.rms - db(rms)) / 20)
    peak = float(np.max(np.abs(x))) or 1e-9
    g = min(g, 10 ** (a.peak / 20) / peak)
    x = x * g
    n_in = int((0.03 if a.loop else 0.005) * SR)
    n_out = int((0.03 if a.loop else 0.04) * SR)
    if len(x) > n_in + n_out:
        x[:n_in] *= np.linspace(0, 1, n_in)
        x[-n_out:] *= np.linspace(1, 0, n_out)
    pcm = np.clip(np.round(x * 32767), -32768, 32767).astype('<i2')
    tmp = SRC / f'{a.id}.wav'
    with wave.open(str(tmp), 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
    dest_dir = AMB if a.ambience else OUT
    dest_dir.mkdir(parents=True, exist_ok=True)
    dest = dest_dir / f'{a.id}.m4a'
    subprocess.run(['afconvert', '-f', 'm4af', '-d', 'aac', '-b', '96000', str(tmp), str(dest)], check=True)
    print(f'{a.id}: {len(x) / SR:.2f} s · peak {db(float(np.max(np.abs(x)))):.1f} dBFS · rms {db(float(np.sqrt(np.mean(x ** 2)))):.1f} dBFS → {dest.relative_to(ROOT)} ({dest.stat().st_size // 1024} KB)')


if __name__ == '__main__':
    main()
