"""Saturday, 05:00. Electric keys, mallets, pizzicato strings and a small rhythm section."""

from orchestra import Score

# Bass and four-note keyboard voicings.
D = (38, 54, 57, 61, 64)
G = (31, 54, 59, 62, 69)
G6 = (43, 52, 57, 59, 62)
Em = (40, 55, 59, 62, 66)
F = (42, 52, 57, 61, 66)
Bm = (35, 54, 57, 61, 62)
Bb = (34, 53, 57, 60, 62)
C = (36, 52, 55, 59, 62)
A = (33, 55, 59, 62, 64)
A7 = (33, 55, 59, 61, 66)
B7 = (35, 51, 57, 59, 66)
E7 = (40, 56, 59, 62, 66)
Dm = (38, 53, 57, 60, 64)
Am = (33, 52, 55, 60, 64)
Ds = (42, 54, 57, 62, 64)
D7 = (38, 54, 60, 64, 69)

avenue = (D, F, G, A7, Bm, E7, Em, A)
viaduct = (G, Ds, F, B7, Em, C, A, A7)
station = (Bm, F, G6, D7, Em, Am, Bb, A7)
gallery = (Dm, C, G6, A, Bm, G, Em, A7)
call = [
    [(0.56, 69, 0.81), (1.55, 76, 0.53), (2.1, 74, 1.53)],
    [(0.07, 73, 1.15), (1.56, 69, 0.51), (2.55, 66, 0.84)],
    [(0.08, 67, 1.35), (1.56, 71, 0.58), (2.53, 74, 0.4), (3.03, 76, 1.1)],
    [(0.54, 73, 0.77), (1.58, 69, 1.32)],
    [(0.04, 66, 0.47), (0.56, 69, 0.93), (1.56, 73, 1.41), (3.16, 74, 0.72)],
    [(0.03, 71, 0.8), (1.07, 68, 0.62), (2.05, 66, 1.44)],
    [(0.55, 67, 0.94), (1.66, 66, 0.43), (2.11, 64, 1.78)],
    [(1.57, 62, 0.47), (2.11, 64, 0.84), (3.53, 66, 0.5)],
]
arch = [
    [(0, 71, 1.68), (2.1, 69, 0.94), (3.56, 67, 0.45)],
    [(0.1, 66, 0.89), (1.56, 62, 0.47), (2.09, 64, 1.52)],
    [(0.58, 66, 0.46), (1.12, 69, 1.29), (2.56, 73, 1.29)],
    [(0.06, 75, 0.42), (0.54, 78, 0.94), (1.62, 71, 1.7)],
    [(0.01, 76, 1.63), (2.09, 74, 0.47), (2.61, 71, 0.88)],
    [(0.06, 67, 1.7), (2.58, 64, 0.8)],
    [(0.53, 62, 0.83), (1.54, 64, 0.38), (2.04, 69, 1.76)],
    [(0.53, 67, 0.65), (1.63, 64, 1.79)],
]
walk = [
    [(0.03, 62, 0.94), (1.56, 69, 0.94), (2.71, 66, 1.29)],
    [(0.55, 61, 0.56), (1.56, 64, 0.84), (2.58, 66, 0.86)],
    [(0.05, 67, 0.93), (1.62, 64, 0.9), (3.01, 62, 0.42)],
    [(0.59, 66, 0.59), (1.53, 69, 0.96), (2.62, 72, 0.95)],
    [(0.06, 71, 0.68), (1.04, 67, 0.39), (1.53, 66, 0.98), (2.61, 64, 1.22)],
    [(0.54, 60, 0.97), (1.58, 64, 0.77), (2.56, 67, 1.28)],
    [(0.03, 65, 1.39), (1.64, 62, 0.69), (2.54, 60, 1.25)],
    [(0.04, 61, 1.73), (2.03, 64, 1.44)],
]
shade = [
    [(0.05, 69, 0.91), (1.05, 76, 1.02), (2.54, 74, 1.08)],
    [(0.05, 72, 0.54), (0.57, 71, 1.44), (2.56, 67, 1.01)],
    [(0.55, 64, 1.36), (2.09, 62, 0.79), (3.01, 59, 0.44)],
    [(0, 64, 2.67)],
    *call[4:5], *arch[:1], *call[6:],
]


def groove(score, b, bar, power):
    if not power:
        return
    sparse = power < 0.5 or bar in (3, 7)
    for i in range(4):
        offset = score.random.normal(0, 0.006)
        score.kit("shake-HighFaster_Down", b + i + offset, (0.063 if i % 2 else 0.091) * power, -0.44, 0.86)
        if not sparse or i % 2:
            score.kit("shake-HighFaster_Up", b + i + 0.57 + offset, 0.067 * power, -0.37, 0.94)
    score.kit("hand-Hit_v2_rr1", b, 0.54 * power, 0.01, 0.69)
    score.kit("hand-Hit_v3_rr1", b + (2.56 if bar % 2 else 2), 0.35 * power, -0.08, 0.72)
    for i in (1, 3):
        score.kit("snare-HitNS_v2_rr1", b + i + 0.03, 0.186 * power, 0.22, 0.94 if i == 1 else 0.87)
        score.kit("hat-Close_rr1", b + i + 0.018, 0.073 * power, 0.29, 0.91)
    if bar % 2:
        score.kit("hand-HitMuted_v2_rr2", b + 3.56, 0.149 * power, -0.33)
    if bar == 7:
        score.kit("snare-HitNS_v4_rr1", b + 2.55, 0.139 * power, 0.16, 0.83)
        score.kit("ride-hit_stick_pp1", b + 3.55, 0.065 * power, -0.41)


def phrase(score, start, chords, melody, lead, beat, strings, climb):
    for i, chord in enumerate(chords):
        b = (start + i) * 4
        root, *keys = chord
        following = chords[(i + 1) % 8][0]
        groove(score, b, i, beat)
        score.note("bass", b, root, 1.38, 0.59)
        if beat:
            score.note("bass", b + (1.57 if i % 2 else 2.06), root + 7, 0.76, 0.41 * beat)
            approach = following + (1 if root > following else -1)
            if i % 2:
                score.note("bass", b + 3.53, approach, 0.4, 0.33 * beat)
        for j, pitch in enumerate(keys):
            score.note("tine", b + j * 0.03, pitch, 1.4 if beat else 3.21, 0.213 - j * 0.012)
            if i != 7:
                score.note("tine", b + (2.56 if i % 2 else 1.56) + j * 0.012, pitch, 0.67, 0.118 * beat)
        if beat > 0.48:
            score.note("pluck", b + 0.56, keys[1], 0.37, 0.17 * beat, -0.39)
            score.note("pluck", b + 2.57, keys[2], 0.38, 0.19 * beat, 0.36)
        score.note("pad", b, keys[-1], 3.95, 0.122)
        if strings:
            score.note("viola", b, keys[1], 3.67, 0.141 * strings)
            score.note("cello", b, root + 12, 3.88, 0.176 * strings)
            if climb:
                score.note("violin", b + 0.29, keys[2] + 12, 3.4, 0.147 * strings)
        if not lead:
            continue
        for j, (time, note, beats) in enumerate(melody[i]):
            weight = 1 if j == 0 else 0.91 if beats > 0.67 else 0.79
            if lead == "vibes":
                score.note("felt", b + time, note, beats, 0.278 * weight, echo=0.16)
                score.note("vibes", b + time + 0.024, note, beats, 0.183 * weight)
            elif lead == "clarinet":
                score.note("clarinet", b + time, note, beats, 0.264 * weight)
                score.note("tine", b + time, note + 12, beats, 0.113 * weight, echo=0.22)
            else:
                score.note("felt", b + time, note, beats, 0.419 * weight, echo=0.17)
                if climb:
                    score.note("vibes", b + time + 0.023, note + 12, beats, 0.114 * weight)


def city():
    score = Score(96, 96, 317, 2.73, 0.015)
    phrase(score, 0, avenue, call, "vibes", 0.39, 0, False)
    phrase(score, 8, viaduct, arch, "felt", 0.88, 0.74, False)
    phrase(score, 16, station, walk, "clarinet", 0.86, 0.31, False)
    phrase(score, 24, avenue, call, "felt", 0.68, 0.72, True)
    phrase(score, 32, gallery, shade, "vibes", 0.45, 0.74, False)
    phrase(score, 40, station, walk, "felt", 0.97, 0.52, False)
    phrase(score, 48, viaduct, arch, "clarinet", 1, 0.78, True)
    phrase(score, 56, gallery, shade, "", 0, 0.74, True)
    phrase(score, 64, station, walk, "vibes", 0.76, 0.27, False)
    phrase(score, 72, avenue, call, "felt", 1, 1, True)
    phrase(score, 80, viaduct, arch, "vibes", 0.45, 0.72, False)
    phrase(score, 88, gallery, shade, "felt", 0.21, 0.72, True)
    score.finish("city")


if __name__ == "__main__":
    city()
