"""Original cut-metal Ducatij wordmark. Cap height 100, baseline 0, descender -23."""

from mathutils.geometry import tessellate_polygon

from fabrication import Panel, Vector, X, silver

# Counters stay open and the two separate dots stay broad enough for the chase camera.
dot = [(0, 84), (22, 84), (22, 103), (0, 103)]
glyphs = {
    "D": [
        [(0, 0), (0, 100), (48, 100), (67, 96), (80, 84), (85, 68), (85, 32),
         (80, 16), (67, 4), (48, 0)],
        [(24, 21), (45, 21), (55, 24), (61, 34), (61, 66), (55, 76), (45, 79), (24, 79)],
    ],
    "u": [[(0, 73), (22, 73), (22, 27), (25, 21), (31, 19), (40, 19), (49, 24),
           (49, 73), (71, 73), (71, 0), (50, 0), (50, 7), (38, 0), (19, 0), (9, 3),
           (2, 11), (0, 22)]],
    "c": [[(64, 73), (64, 54), (32, 54), (24, 51), (22, 44), (22, 29), (24, 22),
           (32, 19), (64, 19), (64, 0), (25, 0), (12, 3), (3, 12), (0, 24),
           (0, 49), (3, 61), (12, 70), (25, 73)]],
    "a": [
        [(5, 73), (47, 73), (59, 71), (68, 64), (71, 52), (71, 0), (51, 0), (51, 6),
         (41, 0), (17, 0), (7, 3), (0, 13), (0, 31), (6, 40), (17, 44), (49, 44),
         (49, 49), (46, 54), (40, 55), (5, 55)],
        [(49, 29), (25, 29), (21, 26), (21, 19), (25, 16), (40, 16), (49, 20)],
    ],
    "t": [[(0, 73), (10, 73), (10, 93), (32, 99), (32, 73), (55, 73), (55, 55),
           (32, 55), (32, 26), (34, 20), (40, 19), (54, 19), (54, 0), (28, 0),
           (17, 3), (11, 12), (10, 22), (10, 55), (0, 55)]],
    "i": [[(0, 0), (0, 73), (22, 73), (22, 0)], dot],
    "j": [[(0, 73), (22, 73), (22, 0), (20, -12), (11, -21), (0, -23),
           (-17, -23), (-17, -6), (-6, -6), (0, -2)], dot],
}


def rim(points, hole):
    # Offset adjacent edges to their intersection, including the inside of the D and a.
    area = sum(p.x * q.y - q.x * p.y for p, q in zip(points, points[1:] + points[:1]))
    if (area < 0) != hole:
        points.reverse()
    offsets = []
    for i, p in enumerate(points):
        a = (p - points[i - 1]).normalized()
        b = (points[(i + 1) % len(points)] - p).normalized()
        offsets.append(Vector((-a.y - b.y, a.x + b.x)) / (1 + a.dot(b)))
    return offsets


def wordmark(parent, centre, up):
    normal = X.cross(up)
    badge = Panel("Ducatij", parent, silver, centre)
    word = "Ducatij"
    tracking = 12
    advances = {char: max(x for x, _ in loops[0]) + tracking for char, loops in glyphs.items()}
    advances["t"] += 4
    advances["i"] += 6
    width = sum(advances[char] for char in word) - tracking
    cursor = -width / 2
    for char in word:
        face, contours = [], []
        for i, loop in enumerate(glyphs[char]):
            points = [Vector(((cursor + x + (y - 50) * 0.13) * 255 / width, (y - 40) * 0.538))
                      for x, y in loop]
            offsets = rim(points, i > 0 and char in "Da")
            previous = []
            for inset, height, color in [
                (-1.25, 0.20, 0x0B0B11), (-0.15, 0.95, 0x292D37),
                (0.0, 4.25, 0xA7B3BF), (1.65, 6.0, 0xE4ECF8),
            ]:
                profile = [p + d * inset for p, d in zip(points, offsets)]
                row = badge.ring(color, (centre + (X * p.x + up * p.y + normal * height) * 0.001
                                         for p in profile))
                if previous:
                    badge.join(previous, row)
                previous = row
            face.extend(row)
            contours.append(profile)
        # The dot is a second solid, whereas D and a have a hole within one outline.
        groups = [[c] for c in contours] if char in "ij" else [contours]
        start = 0
        for group in groups:
            points = [p for contour in group for p in contour]
            area = sum(p.cross(q) for loop in group for p, q in zip(loop, loop[1:] + loop[:1]))
            filled = 0
            for a, b, c in tessellate_polygon(group):
                cross = (points[b] - points[a]).cross(points[c] - points[a])
                if cross < 0:
                    b, c = c, b
                filled += abs(cross)
                badge.faces.append((face[start + a], face[start + b], face[start + c]))
            if abs(area - filled) > 0.01:
                raise ValueError(f"Bad face coverage on {char}: {area} versus {filled}")
            start += len(points)
        cursor += advances[char]
    badge.finish(0.52)
