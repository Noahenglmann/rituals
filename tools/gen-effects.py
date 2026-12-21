#!/usr/bin/env python3
"""Make the music "Effects": soft ambient layers that play over the focus music (content/effects).

Each one is made from scratch here (so they are free to use), is 60 s long and loops without a seam:
noise is shaped in the frequency domain (circular), and every event wraps around the end.

    python3 tools/gen-effects.py content/effects          # all of them
    python3 tools/gen-effects.py content/effects vinyl    # just one
"""
import os, re, subprocess, sys
import numpy as np

SR, DUR = 44100, 60
N = SR * DUR
LUFS = -26.0        # at full amount; the music sits around -22
rng = np.random.default_rng(7)
T = np.arange(N) / SR
TWO = 2 * np.pi


def shaped(shape, n=N, floor=1.0):
    """noise with the spectrum shape(freq array) -> loops seamlessly (circular)"""
    F = np.fft.rfft(rng.standard_normal(n))
    f = np.fft.rfftfreq(n, 1 / SR)
    x = np.fft.irfft(F * shape(np.maximum(f, floor)), n)
    x -= x.mean()
    return x / (np.abs(x).max() + 1e-9)


def pink(f): return 1 / np.sqrt(f)
def brown(f): return 1 / f
def lp(fc, order=2): return lambda f: 1 / np.sqrt(1 + (f / fc) ** (2 * order))
def hp(fc, order=2): return lambda f: 1 - 1 / np.sqrt(1 + (f / fc) ** (2 * order))
def mul(*fs): return lambda f: np.prod([g(f) for g in fs], axis=0)


def slow(period_s, n=N):
    """a smooth random wander that loops: low-passed noise, roughly one change per period"""
    sh = lambda f: np.where(f < 1 / DUR, 0, 1 / np.sqrt(1 + (f * period_s) ** 8))
    return shaped(sh, n, floor=0.0)


def place(out, grain, at, gain=1.0):
    """add a short sound at sample index `at`, wrapping round the end so the loop has no seam"""
    idx = (at + np.arange(len(grain))) % len(out)
    np.add.at(out, idx, grain * gain)


def click(dur, fc, decay, sharp=1.0):
    n = int(SR * dur)
    g = rng.standard_normal(n) * np.exp(-np.arange(n) / (SR * decay))
    # crude band shaping via FFT
    F = np.fft.rfft(g); f = np.fft.rfftfreq(n, 1 / SR)
    g = np.fft.irfft(F * np.exp(-((np.log(np.maximum(f, 1) / fc)) ** 2) / (2 * (0.7 / sharp) ** 2)), n)
    return g / (np.abs(g).max() + 1e-9)


def stereo(l, r=None):
    return np.stack([l, l if r is None else r], 1)


# ------------------------------------------------------------------ the effects

def vinyl():
    # A record, not rain: a soft warm hiss, a low rumble, and crackle that is mostly sparse, sharp
    # ticks (single-sample impulses, not noise bursts) that come round again with every turn of the
    # record (33 1/3 rpm = every 1.8 s), plus a few stray ticks and the odd deeper pop.
    rev = N // 33
    def tick(size):
        n = int(SR * 0.006)
        g = np.zeros(n); g[0] = 1.0; g[1] = -0.6 * rng.uniform(0.3, 1)        # a sharp edge
        g += rng.standard_normal(n) * np.exp(-np.arange(n) / (SR * 0.0004)) * 0.35
        return g * size
    def pop():
        n = int(SR * 0.03); tt = np.arange(n) / SR
        return np.sin(TWO * rng.uniform(90, 220) * tt) * np.exp(-tt / 0.006) + tick(0.5)[:n] if n <= int(SR * 0.006) else \
            np.concatenate([tick(0.6), np.zeros(n - int(SR * 0.006))]) + np.sin(TWO * rng.uniform(90, 220) * tt) * np.exp(-tt / 0.006) * 0.8
    out = []
    pattern = [(rng.integers(rev), rng.uniform(0.15, 0.6)) for _ in range(7)]       # the dust on this record
    for side in range(2):
        ch = shaped(mul(pink, lp(3500), hp(200))) * 0.045                           # surface hiss
        ch += shaped(mul(brown, lp(60, 3))) * 0.10                                   # turntable rumble
        ch *= 0.9 + 0.1 * slow(1.8)
        for k in range(33):                                                          # the same ticks each turn
            for at, size in pattern:
                if rng.random() < 0.85:
                    place(ch, tick(size * rng.uniform(0.7, 1.1) * (1 if side == 0 else rng.uniform(0.6, 1))), k * rev + at)
        for _ in range(int(DUR * 2.5)):                                              # stray ticks
            place(ch, tick(rng.uniform(0.05, 0.3)), rng.integers(N))
        for _ in range(int(DUR * 0.15)):                                             # an occasional soft pop
            place(ch, pop(), rng.integers(N), rng.uniform(0.25, 0.45))
        out.append(ch)
    l, r = out
    # crackle sits near the centre of a record, so keep the sides mostly together
    return stereo(0.75 * l + 0.25 * r, 0.25 * l + 0.75 * r)


def rain():
    # steady soft rain on leaves and a window: a wash of noise plus many tiny drops
    def side():
        bed = shaped(mul(pink, lp(6000), hp(400))) * 0.30
        bed *= 0.85 + 0.15 * slow(6)
        for _ in range(int(DUR * 70)):
            place(bed, click(0.006, rng.uniform(2000, 6000), 0.0012, 1.2), rng.integers(N), rng.uniform(0.02, 0.09))
        for _ in range(int(DUR * 4)):        # a few heavier drops
            place(bed, click(0.015, rng.uniform(800, 2200), 0.003), rng.integers(N), rng.uniform(0.08, 0.2))
        return bed
    return stereo(side(), side())


def fireplace():
    # a low wood-fire roar with crackles and the occasional snap
    roar = shaped(mul(brown, lp(400), hp(40)))
    flick = 0.6 + 0.4 * np.clip(slow(1.5) * 2, -1, 1)
    out = []
    for _ in range(2):
        ch = roar * 0.35 * flick + shaped(mul(pink, lp(1500), hp(200))) * 0.05
        t = 0
        while t < N:                         # crackles come in little bursts
            t += int(rng.exponential(0.35) * SR)
            for _ in range(rng.integers(1, 6)):
                place(ch, click(0.006, rng.uniform(1500, 5000), 0.0012, 1.3), t + rng.integers(0, int(0.08 * SR)), rng.uniform(0.06, 0.25))
        for _ in range(int(DUR * 0.25)):
            place(ch, click(0.03, rng.uniform(600, 1500), 0.006), rng.integers(N), rng.uniform(0.25, 0.45))
        out.append(ch)
    return stereo(*out)


def ocean():
    # slow waves rolling in and washing out, about one every 8.5 s
    waves = 7
    ph = TWO * waves * T / DUR
    env = np.empty(N)
    # each wave: slow build, a fuller crest, a longer hiss as it drains back
    x = (ph / TWO) % 1.0
    env = np.where(x < 0.45, (x / 0.45) ** 1.6, np.exp(-(x - 0.45) / 0.22))
    env = 0.25 + 0.75 * env
    out = []
    for side in range(2):
        e = np.roll(env, int(side * 0.25 * SR))
        low = shaped(mul(brown, lp(500), hp(30))) * 0.55
        wash = shaped(mul(pink, lp(3500), hp(500))) * 0.28
        crest = np.roll(np.where(x < 0.45, 0, np.exp(-(x - 0.45) / 0.12)), int(side * 0.25 * SR))
        out.append(low * e + wash * (0.3 * e + 0.9 * crest))
    return stereo(*out)


def night():
    # a warm summer night: soft air and a few distant crickets
    out = [shaped(mul(pink, lp(900), hp(80))) * 0.12 for _ in range(2)]
    crickets = [(4300, 0.62, 3, 0.7), (4700, 0.85, 4, 0.35), (3900, 1.1, 3, 0.55)]   # pitch, gap, pulses, pan
    for hz, gap, pulses, pan in crickets:
        pulse = np.sin(TWO * hz * np.arange(int(0.022 * SR)) / SR) * np.hanning(int(0.022 * SR))
        chirp = np.zeros(int(0.03 * SR * pulses))
        for k in range(pulses): place(chirp, pulse, int(k * 0.03 * SR))
        t = rng.uniform(0, gap) * SR
        swell = 0.5 + 0.5 * slow(12)
        while t < N:
            a = 0.05 * max(0.15, swell[int(t)])
            place(out[0], chirp, int(t), a * (1 - pan))
            place(out[1], chirp, int(t), a * pan)
            t += gap * SR * rng.uniform(0.93, 1.07)
    return stereo(*out)


def chimes():
    # wind chimes far off in a light breeze: a few soft tubes now and then
    notes = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66]   # C major pentatonic-ish
    ratios, amps = [1, 2.76, 5.40], [1, 0.35, 0.12]
    out = [shaped(mul(pink, lp(700), hp(60))) * 0.06 for _ in range(2)]
    t = 0.0
    breeze = 0.5 + 0.5 * slow(15)
    while t < DUR:
        t += rng.exponential(1.6 / (0.4 + breeze[int(min(t, DUR - 0.01) * SR)]))
        for _ in range(rng.integers(1, 3)):
            hz = rng.choice(notes); n = int(4.0 * SR); tt = np.arange(n) / SR
            g = sum(a * np.sin(TWO * hz * r * tt) * np.exp(-tt * (1.1 + 1.6 * r)) for r, a in zip(ratios, amps))
            g *= np.minimum(1, tt / 0.004)
            pan = rng.uniform(0.2, 0.8); at = int((t + rng.uniform(0, 0.25)) * SR) % N
            v = rng.uniform(0.05, 0.12)
            place(out[0], g, at, v * (1 - pan)); place(out[1], g, at, v * pan)
    return stereo(*out)


def wind():
    # a soft breeze through trees, rising and falling in slow gusts
    out = []
    for side in range(2):
        gust = 0.35 + 0.65 * np.clip(0.5 + 0.7 * slow(9), 0, 1)
        lo = shaped(mul(pink, lp(500), hp(60)))
        hi = shaped(mul(pink, lp(2200), hp(500)))
        out.append(lo * 0.4 * gust + hi * 0.18 * gust ** 2)
    return stereo(*out)


EFFECTS = {'vinyl': vinyl, 'rain': rain, 'fireplace': fireplace, 'ocean': ocean, 'night': night, 'chimes': chimes, 'wind': wind}


def lufs(pcm):
    r = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-',
                        '-af', 'ebur128', '-f', 'null', '-'], input=pcm, capture_output=True, check=True)
    return float(re.findall(r'I:\s+(-?[\d.]+) LUFS', r.stderr.decode())[-1])


def main():
    out_dir = sys.argv[1]
    names = sys.argv[2:] or list(EFFECTS)
    os.makedirs(out_dir, exist_ok=True)
    for name in names:
        st = EFFECTS[name]().astype(np.float32)
        target = LUFS - 3 if name == 'vinyl' else LUFS   # crackle reads louder than its measured level
        st *= np.float32(10 ** ((target - lufs(st.tobytes())) / 20))
        peak = np.abs(st).max()
        if peak > 0.6: st = np.float32(0.6) * np.tanh(st / np.float32(0.6))   # round off the loudest ticks instead of turning it all down
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-',
                        '-c:a', 'libmp3lame', '-b:a', '96k', os.path.join(out_dir, name + '.mp3')], input=st.tobytes(), check=True)
        print(name, 'ok')


if __name__ == '__main__':
    main()
