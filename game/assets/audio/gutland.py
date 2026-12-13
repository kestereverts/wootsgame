"""First Light, Margin of the Field and Homeward. D major, 4/4."""

from orchestra import Score

# Bass, open fifth and three upper voices. The common tones carry across the cuts.
D = (38, 45, 54, 61, 64)
G = (31, 50, 54, 59, 62)
Bm = (35, 42, 50, 57, 61)
A = (33, 52, 55, 59, 62)
F = (42, 49, 52, 57, 61)
Em = (40, 47, 54, 55, 62)
D3 = (42, 50, 57, 62, 64)
A3 = (37, 45, 52, 57, 59)
G6 = (43, 50, 52, 59, 62)
C = (36, 43, 52, 59, 62)
Asus = (33, 45, 52, 57, 62)
D5 = (33, 50, 54, 57, 64)
Bm7 = (35, 47, 54, 57, 62)
A7 = (33, 45, 55, 59, 61)
D6 = (38, 45, 54, 59, 62)

# The first three notes, A E D, are the call. Leave space for the reply.
morning = [
    [(0.48, 69, 1.18), (1.96, 76, 1.38), (3.49, 74, 2.45)],
    [(2.55, 71, 0.58), (3.15, 69, 1.49)],
    [(0.86, 66, 1.74), (2.96, 64, 1.48)],
    [(1.48, 62, 1.76)],
    [(0.04, 66, 1.12), (1.51, 69, 1.06), (2.97, 73, 1.72)],
    [(0.96, 71, 0.47), (1.58, 69, 0.79), (2.49, 67, 1.42)],
    [(0.38, 66, 1.38), (2.02, 64, 0.74), (2.97, 62, 2.16)],
    [(2.52, 64, 0.68), (3.48, 66, 0.95)],
]
ridge = [
    [(0.03, 71, 2.2), (2.49, 73, 0.49), (3.04, 74, 1.61)],
    [(0.93, 76, 1.23), (2.5, 74, 1.28)],
    [(0.42, 73, 1.04), (1.95, 69, 1.31), (3.49, 66, 1.42)],
    [(1.51, 64, 1.19), (2.99, 62, 1.35)],
    [(0.52, 67, 1.24), (1.99, 74, 1.33), (3.49, 73, 1.92)],
    [(1.51, 71, 0.57), (2.43, 69, 1.08)],
    [(0.05, 66, 1.48), (1.99, 64, 1.47)],
    [(0.39, 62, 3.03)],
]
turn = [
    [(0.08, 74, 1.14), (1.51, 81, 1.39), (3.38, 79, 1.48)],
    [(0.95, 78, 1.46), (2.97, 76, 1.5)],
    [(0.52, 74, 1.44), (2.5, 71, 0.51), (3.03, 69, 1.26)],
    [(1.06, 67, 1.5), (2.94, 64, 1.58)],
    [(0.86, 67, 0.97), (1.99, 71, 1.26), (3.5, 74, 1.68)],
    [(1.51, 69, 1.04), (2.86, 66, 1.19)],
    [(0.44, 64, 1.29), (2, 67, 0.92), (3.06, 66, 1.15)],
    [(0.53, 64, 2.94)],
]
path = [
    (D, G, Bm, Asus, F, Em, G, Asus),
    (D, G6, Bm7, A3, F, Em, D5, A7),
    (G, D3, F, Bm, Em, G, Asus, D),
    (Bm7, D3, G6, C, Em, Bm7, G, A7),
    (D, G, Bm, A3, F, Em, G, Asus),
    (G6, D3, Bm, A3, Em, D5, G6, D6),
]


def passage(score, bar, harmony, phrase, dynamic, strings, ripple, voice="felt", answer=0):
    for i, chord in enumerate(harmony):
        b = (bar + i) * 4
        root, fifth, third, upper, top = chord
        step = 0.94 if i % 2 else 1.04
        score.note("felt", b, root, 3.26, 0.292 * dynamic * step)
        score.note("felt", b + 0.05, fifth, 2.89, 0.19 * dynamic)
        score.note("felt", b + 1.02, third, 2.62, 0.158 * dynamic)
        if i not in (2, 7):
            score.note("harp", b + 1.52, upper, 1.62, 0.128 * dynamic)
        if strings:
            swell = strings * (0.65 + 0.34 * (1 - abs(i - 4) / 4))
            score.note("cello", b, root + 12, 3.82, 0.29 * swell)
            score.note("viola", b + 0.12, third, 3.74, 0.212 * swell)
            score.note("violin", b + 0.35, top, 3.18, 0.16 * swell)
        if i % 2 == 0:
            score.note("pad", b, upper, 4.77, 0.147 * dynamic)
        score.note("pad", b - 0.21, fifth + 12, 4, 0.089 * dynamic)
        if ripple:
            pattern = (fifth, top, upper, third, top, upper) if i % 2 else (third, upper, top, fifth, upper, top)
            for pick, (time, note) in enumerate(zip((0.52, 1.02, 1.52, 2.48, 2.98, 3.51), pattern)):
                score.note("harp", b + time, note, 1.3, ripple * (0.11 if pick % 3 else 0.16), echo=0.16)
        for j, (time, note, duration) in enumerate(phrase[i]):
            emphasis = 1.07 if j == 0 else 0.88 if duration < 1 else 0.98
            score.note(voice, b + time, note, duration, dynamic * emphasis * 0.492, echo=0.18)
            if answer and j == 0:
                score.note("harp", b + time + 0.03, note - 12, duration, 0.17 * answer)
        if answer:
            high = (69, 71, 69, 64, 69, 67, 66, 64)[i]
            score.note("violin", b + 0.48, high, 3.31, 0.19 * answer)
        if i in (1, 5) and ripple:
            score.note("vibes", b + 3.48, top + 12, 1.34, 0.049 * ripple, echo=0.27)


def field():
    score = Score(48, 64, 8103, 4.87, 0.063)
    passage(score, 0, path[0], morning, 0.91, 0.28, 0)
    passage(score, 8, path[1], morning, 0.94, 0.75, 0.59, answer=0.43)
    passage(score, 16, path[2], ridge, 0.96, 0.81, 0.23, "harp")
    passage(score, 24, path[3], turn, 1.01, 1, 0.82)
    passage(score, 32, path[4], morning, 1.04, 1.13, 1, answer=1.13)
    passage(score, 40, path[5], ridge, 0.79, 0.4, 0)
    score.finish("field")


def title():
    score = Score(16, 60, 2113, 5.2, 0.085)
    passage(score, 0, path[5], ridge, 0.94, 0.71, 0.29, "harp", 0.53)
    passage(score, 8, path[1], morning, 1, 0.64, 0.36)
    for i, n in enumerate((62, 66, 69, 74, 76)):
        score.note("felt", 0.075 * i, n, 2.34, 0.244 - 0.026 * i, echo=0.28)
    score.finish("title")


def finish():
    score = Score(8, 72, 210, 4.2, 0.059)
    passage(score, 0, (D, G, Bm7, D3, Em, D5, Asus, D6), ridge, 1, 0.74, 0.42)
    for i, n in enumerate((62, 69, 74, 78, 81)):
        score.note("harp", i * 0.13, n, 2.5, 0.37 - i * 0.034, echo=0.29)
    score.finish("finish")


if __name__ == "__main__":
    title()
    finish()
    field()
