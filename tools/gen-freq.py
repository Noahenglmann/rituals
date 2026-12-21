#!/usr/bin/env python3
"""Make a soft, relaxing frequency drone for content/frequencies.

The named frequency (e.g. 639 Hz) stays in the sound, but quietly. Most of the body sits an octave or
two below it (low frequencies stay where they are), where tones feel warm instead of piercing. Under
it, a quiet low "ocean" noise bed. The tone is steady: no pitch drift, no binaural beat unless asked
for, and only a barely-there 15 s swell (noah found the first version's wobble too much). No bright
harmonics. Every part repeats a whole number of times in the track, so it loops without a seam.

    python3 tools/gen-freq.py <hz> <out.mp3> [binaural beat Hz, default 0] [seconds per breath, default 15]
    python3 tools/gen-freq.py 639 content/frequencies/heartspace-639hz.mp3
"""
import re, subprocess, sys
import numpy as np

SR, DUR = 44100, 180
LUFS = -27.0        # loudness of the other drones


def q(x):
    # round to a whole number of cycles in the track, so it loops without a seam (< 0.003 Hz off)
    return round(x * DUR) / DUR


def drone(f, beat=0.0, breath=15.0):
    """beat: Hz difference between the ears. breath: seconds per swell (should divide 180)."""
    n = SR * DUR
    t = np.arange(n) / SR
    rng = np.random.default_rng(int(f))
    two = 2 * np.pi
    BEAT, BREATH = q(beat), q(1 / breath)
    # the body sits in the warm range (an octave or two below a high frequency; low ones stay put)
    body = f
    while body > 380: body /= 2

    def tone(freq, amp, beat=0.0):
        # left at freq, right at freq + beat (0 = steady); loop-exact
        ph = rng.uniform(0, two)
        wob = 0.0   # no pitch drift: noah found any wobble too much
        freq = q(freq)
        l = amp * np.sin(two * freq * t + ph + wob)
        r = amp * np.sin(two * (freq + beat) * t + ph + wob)
        return l, r

    swell = 0.94 + 0.06 * np.sin(two * BREATH * t - np.pi / 2)     # a barely-there slow breath
    swell2 = 0.95 + 0.05 * np.sin(two * (1 / 45) * t)               # slower tide under it
    parts = [
        tone(body / 2, 0.32, BEAT),  # deep warm root
        tone(body, 0.42, BEAT),      # main body
        tone(body * 3 / 2, 0.07), # a quiet fifth above the body for colour
    ]
    # the named frequency itself, soft (for low ones, a soft octave above so laptop speakers carry it)
    parts.append(tone(f, 0.10) if f != body else tone(f * 2, 0.06))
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
    st *= 10 ** (-29 / 20) / np.sqrt((st ** 2).mean())
    return st.astype(np.float32)


def lufs(pcm):
    r = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-',
                        '-af', 'ebur128', '-f', 'null', '-'], input=pcm, capture_output=True, check=True)
    return float(re.findall(r'I:\s+(-?[\d.]+) LUFS', r.stderr.decode())[-1])


def main():
    f, out = float(sys.argv[1]), sys.argv[2]
    beat = float(sys.argv[3]) if len(sys.argv) > 3 else 0.0
    breath = float(sys.argv[4]) if len(sys.argv) > 4 else 15.0
    st = drone(f, beat, breath)
    st = np.clip(st * 10 ** ((LUFS - lufs(st.tobytes())) / 20), -1, 1).astype(np.float32)
    pcm = st.tobytes()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-',
                    '-c:a', 'libmp3lame', '-b:a', '96k', out], input=pcm, check=True)


if __name__ == '__main__':
    main()
