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


def stream():
    # a little brook over stones: a moving wash plus lots of tiny bubbles
    out = []
    for _ in range(2):
        ch = shaped(mul(pink, lp(3000), hp(250))) * 0.22 * (0.8 + 0.2 * slow(0.6))
        for _ in range(int(DUR * 45)):
            n = int(SR * rng.uniform(0.015, 0.045)); tt = np.arange(n) / SR
            f0 = rng.uniform(350, 1300)
            ph = TWO * np.cumsum(f0 * (1 + tt * rng.uniform(4, 14))) / SR     # a bubble rises in pitch as it pops
            place(ch, np.sin(ph) * np.exp(-tt / (n / SR / 3)) * np.minimum(1, tt / 0.002), rng.integers(N), rng.uniform(0.03, 0.12))
        out.append(ch)
    return stereo(*out)


def thunder():
    # a gentle rain with thunder rolling far away now and then
    out = [shaped(mul(pink, lp(4500), hp(400))) * 0.14 for _ in range(2)]
    for at in [3.0, 21.0, 39.5, 52.0]:
        n = int(SR * 9); tt = np.arange(n) / SR
        env = (1 - np.exp(-tt / 0.5)) * np.exp(-tt / 2.6) * (0.6 + 0.4 * slow(0.5, n)[:n])
        for k, ch in enumerate(out):
            roll = shaped(mul(brown, lp(160, 3), hp(25)), n) * env
            place(ch, roll, int((at + 0.05 * k) * SR), rng.uniform(0.7, 0.95))
    return stereo(*out)


def birdsong():
    # a few birds in the morning, not too close
    out = [shaped(mul(pink, lp(800), hp(80))) * 0.05 for _ in range(2)]
    birds = [(2600, 3600, 0.09, 4, 6.0, 0.3), (3200, 2400, 0.06, 6, 8.5, 0.75), (2000, 2900, 0.14, 3, 11.0, 0.55)]
    for lo, hi, ln, notes, every, pan in birds:
        t = rng.uniform(0, every)
        while t < DUR:
            for k in range(rng.integers(max(2, notes - 1), notes + 2)):
                n = int(SR * ln * rng.uniform(0.8, 1.2)); tt = np.arange(n) / SR
                f = np.linspace(lo, hi, n) * rng.uniform(0.95, 1.05) * (1 + 0.04 * np.sin(TWO * 30 * tt))
                g = np.sin(TWO * np.cumsum(f) / SR) * np.hanning(n)
                at = int((t + k * ln * 1.4) * SR) % N; v = rng.uniform(0.05, 0.1)
                place(out[0], g, at, v * (1 - pan)); place(out[1], g, at, v * pan)
            t += every * rng.uniform(0.7, 1.3)
    return stereo(*[np.fft.irfft(np.fft.rfft(c) * lp(6000)(np.maximum(np.fft.rfftfreq(N, 1 / SR), 1)), N) for c in out])


def purr():
    # a cat purring on your lap: a soft rumble, a little louder breathing out than in
    breath = 2.0
    x = (T / breath) % 1.0
    env = np.where(x < 0.42, 0.55 * np.sin(np.pi * x / 0.42), np.sin(np.pi * (x - 0.42) / 0.58))
    rate = np.where(x < 0.42, 23.0, 26.0)
    buzz = 0.5 + 0.5 * np.sin(TWO * np.cumsum(rate) / SR)
    body = shaped(mul(brown, lp(350, 3), hp(30)))
    ch = body * (buzz ** 2) * (0.15 + 0.85 * env)
    return stereo(ch, np.roll(ch, int(0.004 * SR)))


def bowl():
    # a singing bowl, struck softly every 15 s and left to ring
    out = [shaped(mul(pink, lp(500), hp(60))) * 0.02 for _ in range(2)]
    f = 220.0
    parts = [(1.0, 1.0, 9.0), (2.71, 0.45, 5.0), (5.15, 0.18, 2.5), (8.4, 0.06, 1.2)]
    n = int(SR * 15); tt = np.arange(n) / SR
    for k in range(4):
        g = sum(a * np.sin(TWO * q(f * r) * tt) * np.exp(-tt / d) for r, a, d in parts)
        g += 0.25 * np.sin(TWO * q(f + 0.5) * tt) * np.exp(-tt / 9.0)        # the gentle, slow shimmer of a real bowl
        g *= np.minimum(1, tt / 0.003)
        for c, ch in enumerate(out): place(ch, g, int((k * 15 + 0.6 + 0.01 * c) * SR), 0.3)
    return stereo(*out)


def q(x):
    return round(x * DUR) / DUR


def clock():
    # an old wooden clock on the wall: tick, tock
    out = [shaped(mul(pink, lp(600), hp(60))) * 0.03 for _ in range(2)]
    for k in range(DUR):
        g = click(0.03, 2600 if k % 2 == 0 else 2150, 0.004, 1.6)
        n = len(g); tt = np.arange(n) / SR
        g = g + 0.5 * np.sin(TWO * (900 if k % 2 == 0 else 780) * tt) * np.exp(-tt / 0.01)     # the wooden case
        for c, ch in enumerate(out): place(ch, g, int((k + 0.0008 * c) * SR), 0.22)
    return stereo(*out)


def hush():
    # a deep, soft hush (brown noise): covers other sounds without drawing attention
    return stereo(shaped(mul(brown, lp(700), hp(30))), shaped(mul(brown, lp(700), hp(30))))


def strike(seed):
    """one big, rare lightning strike: a close crack that splits into crackles, then a long heavy rumble.
    Played now and then over Thunder by the app (not part of its loop)."""
    r = np.random.default_rng(seed)
    n = int(SR * 11); tt = np.arange(n) / SR
    out = []
    for side in range(2):
        crack = shaped(mul(pink, hp(300), lp(9000)), n) * np.exp(-tt / 0.07) * (tt < 0.6)
        crackle = np.zeros(n)
        for _ in range(40):
            at = int(r.exponential(0.25) * SR) % int(SR * 1.2)
            place(crackle, click(0.01, r.uniform(800, 4000), 0.003), at, r.uniform(0.1, 0.4) * np.exp(-at / SR / 0.5))
        body = shaped(mul(brown, lp(220, 3), hp(22)), n)
        env = (1 - np.exp(-tt / 0.12)) * np.exp(-tt / 3.2) * (0.65 + 0.35 * np.clip(slow(0.4, n)[:n] * 2, -1, 1))
        x = 0.9 * crack + 0.5 * crackle + 1.1 * body * env
        x *= np.minimum(1, (n - np.arange(n)) / (SR * 1.5))     # tail fades to silence
        out.append(np.roll(x, int(side * 0.004 * SR)))
    return stereo(*out)


EFFECTS = {'vinyl': vinyl, 'rain': rain, 'fireplace': fireplace, 'ocean': ocean, 'night': night, 'chimes': chimes, 'wind': wind,
           'stream': stream, 'thunder': thunder, 'birdsong': birdsong, 'purr': purr, 'bowl': bowl, 'clock': clock, 'hush': hush}


def lufs(pcm):
    r = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-',
                        '-af', 'ebur128', '-f', 'null', '-'], input=pcm, capture_output=True, check=True)
    return float(re.findall(r'I:\s+(-?[\d.]+) LUFS', r.stderr.decode())[-1])


def main():
    out_dir = sys.argv[1]
    # Record and Wind chimes are real recordings now (Epidemic Sound "Vinyl Crackle 02" and Koshi Aria chimes, looped); name them to remake the synth ones
    names = sys.argv[2:] or [n for n in EFFECTS if n not in ('vinyl', 'chimes')]
    os.makedirs(out_dir, exist_ok=True)
    if 'strikes' in names:   # the app now uses real recorded strikes (Epidemic Sound); name 'strikes' to remake synth ones
        names = [n for n in names if n != 'strikes']
        for k in (1, 2, 3):
            st = strike(100 + k).astype(np.float32)
            st *= np.float32(10 ** ((LUFS + 5 - lufs(st.tobytes())) / 20))
            st = np.float32(0.85) * np.tanh(st / np.float32(0.85))
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-',
                            '-c:a', 'libmp3lame', '-b:a', '96k', os.path.join(out_dir, f'thunder-strike-{k}.mp3')], input=st.tobytes(), check=True)
            print('strike', k, 'ok')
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
