"""Rain on the Chao Phraya. 160 BPM, alternating between D minor and the daylight theme."""

import numpy as np

from orchestra import Score, TAU, timebase
from studio import band, fade, frames, level

# Root, four sustained voices, and the top of the sequencer pattern.
D = (38, 53, 57, 60, 64, 69)
Bb = (34, 53, 57, 60, 62, 69)
F = (29, 53, 57, 60, 67, 72)
C = (36, 52, 55, 60, 62, 67)
G = (31, 53, 58, 62, 65, 69)
A = (33, 52, 57, 62, 64, 69)
A7 = (33, 52, 55, 61, 64, 67)
D5 = (33, 53, 57, 60, 62, 69)
Eb = (39, 51, 55, 58, 62, 67)
G6 = (31, 52, 55, 58, 62, 69)
Bm = (35, 54, 57, 61, 62, 69)
Gold = (31, 54, 59, 62, 66, 71)
Sun = (38, 54, 57, 61, 64, 69)
Em = (40, 55, 59, 62, 64, 71)
neon = (D, D, Bb, Bb, F, F, C, A)
cross = (G, Bb, D, D5, G, Bb, A, A7)
rise = (Bb, C, D, F, G, D5, Bb, C)
dark = (D, Eb, Bb, G, D, C, Bb, A7)
bridge = (Sun, Sun, Gold, Gold, Bm, Em, A, A7)
river = (Gold, A, Bm, Sun, Gold, Em, A, Sun)

# One phrase per eight bars. The first figure is shared with the sunrise.
theme = [
    [(0, 69, 0.94), (1.51, 76, 0.72), (2.51, 74, 2.71)],
    [(2, 72, 0.47), (2.75, 69, 0.8)],
    [(0, 65, 1.24), (1.52, 69, 0.64), (2.51, 74, 2.13)],
    [(1.52, 72, 0.72), (2.51, 69, 0.99), (3.53, 65, 0.39)],
    [(0.01, 67, 1.27), (1.5, 69, 0.75), (2.5, 72, 1.95)],
    [(1.5, 76, 0.74), (2.51, 77, 0.71), (3.5, 76, 0.36)],
    [(0, 74, 1.42), (1.5, 72, 0.74), (2.51, 67, 1.27)],
    [(0, 69, 2.42), (3.51, 64, 0.39)],
]
tunnel = [
    [(0, 67, 0.81), (1, 69, 0.41), (1.51, 70, 1.21), (3.01, 74, 1.13)],
    [(0.56, 76, 0.5), (1.51, 77, 1.66)],
    [(0, 76, 1.33), (1.52, 74, 0.71), (2.52, 72, 0.73)],
    [(0, 69, 1.51), (2.54, 65, 1.07)],
    [(0.01, 62, 0.87), (1.03, 65, 0.62), (2, 67, 0.8), (3.01, 69, 1.14)],
    [(1.52, 70, 0.84), (2.52, 74, 1.17)],
    [(0.01, 76, 1.33), (1.52, 74, 0.87), (2.55, 69, 1.24)],
    [(0.03, 73, 1.42), (2.04, 69, 1.71)],
]
lift = [
    [(0, 77, 1.22), (1.51, 76, 0.71), (2.5, 74, 1.47)],
    [(0.01, 72, 1.51), (2.51, 67, 1.41)],
    [(0.02, 69, 1.1), (1.51, 76, 0.94), (2.53, 74, 1.31)],
    [(0.04, 72, 2.46), (3.51, 69, 0.41)],
    [(0, 70, 1.25), (1.53, 69, 0.71), (2.53, 67, 0.91)],
    [(0.03, 65, 1.21), (1.51, 69, 0.71), (2.5, 74, 1.19)],
    [(0, 77, 1.12), (1.53, 76, 0.72), (2.5, 74, 0.98)],
    [(0.01, 72, 1.46), (1.56, 67, 0.68), (2.52, 64, 0.88)],
]
home = [
    [(0.03, 69, 0.99), (1.52, 76, 0.72), (2.49, 74, 2.52)],
    [(1.57, 73, 0.75), (2.53, 69, 1.2)],
    [(0.01, 71, 1.42), (1.55, 74, 0.73), (2.5, 78, 1.97)],
    [(0.58, 76, 0.78), (1.52, 74, 1.71)],
    [(0, 71, 0.96), (1.5, 73, 0.76), (2.53, 74, 1.29)],
    [(0.52, 76, 1.22), (2.51, 71, 0.86)],
    [(0.03, 69, 1.26), (1.58, 66, 0.62), (2.49, 64, 1.29)],
    [(0.01, 62, 2.52)],
]


def kick():
    t = timebase(0.52)
    phase = TAU * (49 * t + 2.9 * (1 - np.exp(-36 * t)) + 0.31 * (1 - np.exp(-810 * t)))
    transient = np.random.default_rng(1404).normal(size=len(t)) * np.exp(-255 * t)
    data = np.sin(phase) * np.exp(-9.8 * t) + 0.43 * transient
    return fade(np.tanh(data * 1.68), 0.0007, 0.11)[:, None]


def sweep(score, end, bars, amount, side):
    t = timebase(score.beat * 4 * bars)
    u = t / t[-1]
    wash = band(score.random.normal(size=len(u)), 1350, 8200)
    rise = np.sin(TAU * (149 * t + 44 * u ** 2 * t))
    data = level(fade((0.39 * wash + 0.033 * rise) * u ** 3, 0.3, 0.114), -21)
    score.place(data[:, None], (end - bars) * 4 * score.beat, amount, side, 0.51)


def drumline(score, drum, b, bar, drive, half):
    if not drive:
        return
    if half:
        hits = (0, 2.75) if bar % 2 == 0 else (0, 1.5, 3.5)
        backbeat = (2,)
    else:
        hits = ((0, 1.75, 2.5), (0, 1.5, 2.75), (0, 2.5), (0, 1.75, 2.5, 3.5))[bar % 4]
        backbeat = (1, 3)
    if bar == 7:
        hits = (0, 1.5) if half else (0, 0.75, 2.5)
    for i, t in enumerate(hits):
        at = (b + t) * score.beat
        score.place(drum, at, (1.74 if i == 0 else 1.41) * drive, 0, 0, True)
        start = frames(at)
        recovery = np.exp(-timebase(0.19) * 17)
        score.pump[start:start + len(recovery)] *= 1 - 0.53 * drive * recovery
    for t in backbeat:
        score.kit("snare-HitSN_v6_rr2", b + t + 0.008, 0.844 * drive, -0.08, 0.91)
        score.kit("snare-HitNS_v4_rr1", b + t + 0.025, 0.493 * drive, 0.16, 1.17, 0.26)
    for i in range(8):
        if bar == 7 and i > 5:
            continue
        off = i % 2
        hit = "hat-HitC_v2_rr1" if off else "hat-HitC_v1_rr2"
        if i == 5 and bar % 2 == 0:
            hit = "hat-HitLoose_rr1"
        amount = 0.094 if not off else (0.201 if i in (1, 5) else 0.149)
        score.kit(hit, b + i / 2 + off * 0.029, amount * drive, 0.32, 1.12 if bar % 2 else 1.04)
        if off and not half:
            score.kit("shake-HighFaster_Up", b + i / 2 - 0.23, 0.057 * drive, -0.49)
    if not half:
        if bar % 2:
            score.kit("snare-HitSN_v3_rr2", b + 1.78, 0.191 * drive, -0.31, 1.14)
        if bar in (2, 6):
            score.kit("hat-HitO_rr2", b + 3.52, 0.138 * drive, 0.21, 1.24)
    if bar == 7:
        for i in range(3):
            score.kit("snare-HitSN_v3_rr1", b + 3.26 + 0.25 * i, drive * (0.174 + i * 0.108),
                      0.1 - i * 0.17, 1 + 0.064 * i)


def bassline(score, b, root, bar, amount, half):
    if half:
        notes = ((0, 0, 1.29), (1.58, 12, 0.31), (2.52, 0, 1.03))
    elif bar % 2:
        notes = ((0, 0, 0.67), (1.02, 0, 0.28), (1.52, 12, 0.59), (2.52, 0, 0.59), (3.48, 7, 0.39))
    else:
        notes = ((0, 0, 1.19), (1.53, 7, 0.4), (2.12, 12, 0.26), (2.52, 0, 0.79))
    for offset, inc, length in notes:
        score.note("sub", b + offset, root + inc, length, amount * (0.44 if inc else 0.61))


def section(score, drum, bar, chords, melody, drive, steps, strings, half=False, lead="reed"):
    for i, chord in enumerate(chords):
        b = (bar + i) * 4
        root, *upper = chord
        drumline(score, drum, b, i, drive, half)
        bassline(score, b, root, i, 0.59 + 0.52 * drive, half)
        for k, note in enumerate(upper[:4]):
            score.note("pad", b + 0.028 * k, note, 3.91, 0.205 if k > 0 else 0.18)
        if strings:
            score.note("cello", b, root + 12, 3.94, 0.23 * strings)
            score.note("violin", b, upper[3] + 12, 3.64, strings * 0.199)
        if steps:
            pattern = (0, 1, 3, 1, 2, 1, 4, 3) if i % 2 == 0 else (0, 2, 3, 4, 2, 3, 1, 2)
            for pick, n in enumerate(pattern):
                position = -0.33 if pick % 2 else 0.34
                vol = steps * (0.216 if pick in (0, 3, 6) else 0.121)
                score.note("glass", b + pick / 2, upper[n] + 12, 0.32, vol, position, echo=0.32)
        if melody:
            for j, (time, note, length) in enumerate(melody[i]):
                gain = 0.385 if j == 0 else 0.332
                score.note(lead, b + time, note, length, gain, echo=0.225)
                score.note("felt", b + time + 0.02, note, length, 0.225 if lead == "reed" else 0.32)
        if i == 0 and drive:
            score.kit("ride-hit_pp1", b, 0.149 * drive, -0.47, 0.93, 0.42)


def bangkok():
    score = Score(128, 160, 404, 3.2)
    drum = kick()
    section(score, drum, 0, neon, theme, 0.72, 0.54, 0.39, True, "tine")
    section(score, drum, 8, rise, lift, 1, 0.88, 0.62)
    section(score, drum, 16, cross, tunnel, 1, 0.66, 0.8)
    section(score, drum, 24, dark, None, 0.52, 1, 0.26, True)
    section(score, drum, 32, neon, theme, 1, 0.67, 0.94)
    section(score, drum, 40, rise, lift, 0.96, 0.96, 0.5, False, "tine")
    section(score, drum, 48, dark, None, 0.93, 0.98, 0.75)
    section(score, drum, 56, cross, tunnel, 0.62, 0, 0.82, True, "tine")
    section(score, drum, 64, neon, theme, 0.19, 0.41, 1.21, True, "vibes")
    section(score, drum, 72, rise, lift, 1, 1, 0.64)
    section(score, drum, 80, cross, tunnel, 1, 0.76, 0.92)
    section(score, drum, 88, dark, None, 1, 1, 0.45)
    section(score, drum, 96, neon, theme, 0.83, 0.92, 0.74, False, "tine")
    section(score, drum, 104, bridge, home, 0.47, 0.51, 1.36, True, "tine")
    section(score, drum, 112, river, home, 1, 1, 1.19)
    section(score, drum, 120, rise, lift, 0.95, 0.72, 0.87)
    for bar in (8, 24, 32, 48, 64, 72, 88, 104, 112, 120):
        sweep(score, bar, 2, 0.97, 0.16 if bar % 16 else -0.27)
    score.finish("bangkok")


if __name__ == "__main__":
    bangkok()
