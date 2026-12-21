#!/usr/bin/env python3
"""Make a soft, relaxing frequency drone for content/frequencies.

The named frequency (e.g. 639 Hz) stays in the sound, but quietly. Most of the body sits one and
two octaves below it, where tones feel warm instead of piercing. On top: a gentle 6 Hz binaural
shimmer (left and right ears a few Hz apart, best on headphones), a slow ~10 s breathing swell,
and a quiet low "ocean" noise bed. No bright harmonics. Every part repeats a whole number of times
in the track, so it loops without a seam.

    python3 tools/gen-freq.py 639 content/frequencies/heartspace-639hz.mp3
"""
import subprocess, sys
import numpy as np

SR, DUR = 44100, 180
BEAT = 6.0          # Hz difference between ears (theta, calm)
BREATH = 1 / 10     # one swell every 10 s


def drone(f):
    n = SR * DUR
    t = np.arange(n) / SR
    rng = np.random.default_rng(int(f))
    two = 2 * np.pi

    def tone(freq, amp, beat=0.0, drift=0.0):
        # left at freq, right at freq + beat; a slow tremble keeps it alive, all loop-exact
        ph = rng.uniform(0, two)
        wob = drift * np.sin(two * (1 / 30) * t + ph)
        l = amp * np.sin(two * freq * t + ph + wob)
        r = amp * np.sin(two * (freq + beat) * t + ph + wob)
        return l, r

    swell = 0.82 + 0.18 * np.sin(two * BREATH * t - np.pi / 2)     # 0.64..1.0, breath-slow
    swell2 = 0.85 + 0.15 * np.sin(two * (1 / 45) * t)               # slower tide under it
    parts = [
        tone(f / 4, 0.32, BEAT, 0.4),   # deep warm root
        tone(f / 2, 0.42, BEAT, 0.3),   # main body
        tone(f, 0.10, 0, 0.2),          # the named frequency, soft
        tone(f * 3 / 4, 0.07, 0, 0.5),  # a quiet fifth below for colour
    ]
    L = sum(p[0] for p in parts) * swell
    R = sum(p[1] for p in parts) * swell

    # brown-ish noise bed, low-passed (circular FFT filter, so it loops cleanly)
    def bed():
        w = rng.standard_normal(n)
        F = np.fft.rfft(w)
        fr = np.fft.rfftfreq(n, 1 / SR)
        shape = 1 / np.maximum(fr, 20) * (1 / (1 + (fr / 500) ** 4))
        x = np.fft.irfft(F * shape, n)
        return x / np.abs(x).max()
    L = L + 0.10 * bed() * swell2
    R = R + 0.10 * bed() * swell2

    st = np.stack([L, R], 1)
    st *= 10 ** (-29 / 20) / np.sqrt((st ** 2).mean())   # about -27 LUFS, like the other drones
    return np.clip(st, -1, 1).astype(np.float32)


def main():
    f, out = float(sys.argv[1]), sys.argv[2]
    pcm = drone(f).tobytes()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-',
                    '-c:a', 'libmp3lame', '-b:a', '96k', out], input=pcm, check=True)


if __name__ == '__main__':
    main()
