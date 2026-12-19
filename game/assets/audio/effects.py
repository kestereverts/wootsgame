"""Edit the location takes and build the sample-accurate engine and effects banks."""

import json

import numpy as np
from scipy import ndimage, signal

from studio import CUES, RATE, band, export, fade, frames, level, loop, recordings

takes = dict(recordings("locations"))


def cut(key, start=0, end=None, stereo=False, low=30, high=0):
    data = takes[key][frames(start):frames(end) if end else None]
    return band(data if stereo else data.mean(axis=1), low, high)


def bed(key, start, end, overlap, low=30, high=0):
    return loop(cut(key, start, end, low=low, high=high), overlap)


def hit(key, start, end, low=40, high=0, attack=0.005, release=0.048):
    return fade(cut(key, start, end, low=low, high=high), attack, release)


def stationary(key, start, curve, frequency, low=32, high=10500):
    """Undo a recorded rev sweep in crank angle, then crossfade whole groups of cycles."""
    time, pitch = np.asarray(curve).T
    source = cut(key, start, start + time[-1], low=low, high=high)
    phase = np.cumsum(np.interp(np.arange(len(source)) / RATE, time, pitch)) / RATE
    cycles = int(phase[-1])
    per_cycle = round(RATE / frequency)
    index = np.interp(np.arange(cycles * per_cycle) / per_cycle, phase, np.arange(len(source)))
    raw = np.interp(index, np.arange(len(source)), source).reshape(cycles, per_cycle)
    # Keep exhaust harmonics in phase when stretching a short throttle sweep. Leave the
    # cycle-to-cycle differences in the recording so the pipe still sounds rough.
    window = max(3, round(frequency * 0.08))
    energy = ndimage.uniform_filter1d(np.mean(raw ** 2, axis=1), window)
    raw = raw / np.sqrt(energy[:, None])
    # Estimate the small speed error left by the hand-drawn pitch curve from the phase
    # drift of the strongest engine orders. Preserve the irregularity of individual firings.
    orders = np.arange(1, 13)
    harmonics = np.fft.rfft(raw, axis=1)[:, orders]
    drift = np.angle(harmonics[1:] * harmonics[:-1].conj()) / (2 * np.pi * orders)
    weights = np.abs(harmonics[1:] * harmonics[:-1])
    offset = np.sum(weights * np.clip(drift, -0.035, 0.035), axis=1) / weights.sum(axis=1)
    correction = ndimage.gaussian_filter1d(offset, 1.24)
    axis = np.arange(cycles) + np.cumsum(np.r_[0, correction])
    raw = np.interp(np.interp(np.arange(raw.size) / per_cycle, axis, np.arange(cycles)) * per_cycle,
                    np.arange(raw.size), raw.ravel()).reshape(raw.shape)[1:-2]
    # Vary the source positions to avoid an audible repeating sweep at constant speed.
    step = min(len(raw) // 5, max(4, round(0.106 * frequency)))
    count = round(5.5 * frequency / step)
    rng = np.random.default_rng(len(source))
    output = np.zeros((count * step, per_cycle))
    weight = np.sin(np.linspace(0, np.pi, 2 * step, endpoint=False)) ** 2
    for i in range(count):
        first = rng.integers(1, len(raw) - 2 * step)
        pos = step * i
        chunk = raw[first:first + 2 * step].reshape(-1)
        if i:
            current = chunk[:step * per_cycle]
            previous = output[pos:pos + step].reshape(-1)
            corr = signal.correlate(previous, current, mode="same", method="fft")
            mid = len(previous) // 2
            offset = np.argmax(corr[mid - per_cycle // 2:mid + per_cycle // 2]) - per_cycle // 2
            begin = first * per_cycle - offset
            chunk = raw.ravel()[begin:begin + len(chunk)]
        indices = (pos + np.arange(2 * step)) % len(output)
        output[indices] += chunk.reshape(-1, per_cycle) * weight[:, None]
    return even(loop(output.ravel(), step * per_cycle / RATE))


def even(data):
    power = ndimage.uniform_filter1d(data ** 2, frames(0.13), mode="wrap")
    return data / np.sqrt(np.maximum(power, 0) + np.mean(power) * 0.18)


def combustion(rpm, twin=False):
    """A four-stroke exhaust pulse train through short, damped pipe resonances."""
    rng = np.random.default_rng(rpm)
    cycle = round(RATE * 120 / rpm)
    count = round(3 * RATE / cycle)
    length = cycle * count
    order = [0, 270 / 720] if twin else np.arange(6) / 6
    out = np.zeros(length)
    t = np.arange(frames(0.065)) / RATE
    wave = np.zeros_like(t)
    modes = [(119, 41, 1), (255, 66, 0.57), (414, 103, 0.53), (887, 213, 0.24)] if twin else [
        (72, 39, 1), (142, 64, 0.66), (311, 100, 0.34), (657, 212, 0.18)
    ]
    for hz, damping, amount in modes:
        wave += amount * np.sin(2 * np.pi * hz * t) * np.exp(-t * damping)
    for i in range(count):
        for j, phase in enumerate(order):
            tick = round((i + phase + rng.normal(0, 0.0016)) * cycle)
            pressure = rng.normal(1, 0.095) * (0.85 if j == 1 else 1)
            pulse = pressure * wave + rng.normal(0, 0.18, len(t)) * np.exp(-t * 324)
            out[(np.arange(len(t)) + tick) % length] += pulse
    return band(np.tile(out, 2), 34, 2100)[length:]


def turbo():
    rng = np.random.default_rng(59)
    air = rng.normal(0, 1, frames(3))
    blow = band(air, 460, 2400)
    whistle = band(air, 1000, 1019, 3)
    return loop(level(blow, -18) + level(whistle, -21), 0.63)


def buffeting():
    rng = np.random.default_rng(814)
    turbulence = rng.normal(0, 1, frames(8))
    pressure = band(turbulence, 49, 314)
    whir = band(turbulence, 250, 2410)
    gust = band(rng.normal(0, 1, len(pressure)), 1.7, 9.5)
    air = level(pressure, -20) + level(whir, -25)
    return loop(air * (1 + 0.39 * np.tanh(gust / np.std(gust))), 0.82)


def friction():
    rng = np.random.default_rng(907)
    metal = even(cut("scuff", 0.1, 0.73, low=350, high=4400))
    grit = band(rng.normal(size=frames(4)), 120, 3300)
    rasp = np.zeros_like(grit)
    for i in range(94):
        size = frames(rng.uniform(0.054, 0.18))
        sample = rng.integers(0, len(metal) - size)
        index = rng.integers(0, len(grit) - size)
        rasp[index:index + size] += metal[sample:sample + size] * np.hanning(size)
    return loop(level(grit) + level(rasp, -22), 0.25)


def tread():
    rng = np.random.default_rng(317)
    soil = band(rng.normal(size=frames(4)), 48, 340)
    grit = np.zeros_like(soil)
    grains = cut("seeds", low=320, high=6400)
    for _ in range(220):
        size = frames(rng.uniform(0.008, 0.049))
        start = rng.integers(len(grains) - size)
        i = rng.integers(len(grit) - size)
        grit[i:i + size] += grains[start:start + size] * np.hanning(size)
    return loop(level(soil, -20) + level(even(grit), -23), 0.35)


def threshold():
    shoe = hit("shoes", 1.072, 1.48, 95, 5500)
    t = np.arange(frames(0.18)) / RATE
    plate = sum(np.sin(t * (2 * np.pi * freq)) * np.exp(-t * decay)
                for freq, decay in [(321, 39), (857, 56), (1562, 67), (3171, 119)])
    ring = signal.fftconvolve(shoe, plate)[:len(shoe)]
    return level(shoe) + level(ring, -24)


def overrun():
    rng = np.random.default_rng(139)
    t = np.arange(frames(0.255)) / RATE
    exhaust = np.zeros_like(t)
    for start, volume in [(0, 1), (0.057, 0.43), (0.128, 0.24)]:
        u = np.maximum(0, t - start)
        gas = np.sin(2 * np.pi * (141 * u + 0.95 * (1 - np.exp(-130 * u))))
        crackle = band(rng.normal(0, 1, len(t)), 100, 4400) * (u > 0)
        exhaust += volume * (gas * np.exp(-51 * u) + 2.4 * crackle * np.exp(-115 * u))
    return fade(np.tanh(exhaust * 2.3), 0.001, 0.06)


def chime(notes):
    t = np.arange(frames(1.7)) / RATE
    out = np.zeros_like(t)
    for start, freq, gain in notes:
        u = np.maximum(0, t - start)
        for ratio, amp, fall in [(1, 1, 4), (2.016, 0.27, 8), (3.94, 0.12, 12), (5.46, 0.05, 29)]:
            out += gain * amp * np.sin(u * 2 * np.pi * freq * ratio) * np.exp(-fall * u)
    return fade(out, 0.003, 0.3)


def bank(name, clips, rate=32000):
    audio = []
    sizes = {}
    padding = round(0.03 * rate)
    cursor = 0
    for key, clip in clips.items():
        data = signal.resample_poly(level(clip, -19, -2.5), rate, RATE, padtype="wrap")
        audio.append(np.pad(data, padding, mode="wrap"))
        sizes[key] = {"start": (cursor + padding) / rate, "length": len(data) / rate}
        cursor += len(data) + 2 * padding
    export(f"{name}.flac", np.concatenate(audio), rate)
    return sizes


def ambience(name, parts):
    length = frames(36)
    mix = np.zeros((length, 2))
    for key, volume, low, high, offset in parts:
        texture = loop(cut(key, stereo=True, low=low, high=high), 2)
        mix += np.resize(np.roll(level(texture, volume), frames(offset), axis=0), mix.shape)
    export(f"{name}-air.mp3", level(loop(mix, 3)), bitrate="160k")


start = bank("start", {
    "field": bed("ignition", 1.2, 3.74, 0.52, 27, 6400),
    "city": bed("idle", 1.1, 3.61, 0.49, 28, 6200),
    "bangkok": bed("twin", 0.035, 1.63, 0.28, 60),
    "governor": bed("cab", 0.8, 3.55, 0.55, 32, 2300),
    "intake": stationary("intake", 0.23, [(0,32), (0.9,39.2), (1.94,47), (2.52,53.1), (2.91,56.9)], 44),
    "pump": bed("ram", 1.27, 2.51, 0.31, 95, 5300),
    "stop": hit("ram", 4.07, 4.93, 60, 4700),
    "dump": hit("vent", 0.12, 1.42, 370, 10800),
    "clunk": hit("clunk", 0.018, 0.43),
    "gear": hit("handle", 0.202, 0.64),
    "horn": hit("horn", 1.06, 1.6, 100, 7200),
}, 22050)
shared = bank("shared", {
    "bump": hit("bump", 0, 0.36),
    "scrape": friction(),
    "impact": hit("impact", 0.008, 0.82, 40, 3900),
    "turbo": turbo(),
    "spring": bed("spring", 0.09, 2.45, 0.39, 81, 2700),
    "loose": bed("fittings", 0.21, 4.12, 0.52, 126, 5700),
    "tyre": bed("asphalt", 0, 8.6, 1.2, 55),
    "skid": bed("skid", 0.41, 1.44, 0.26, 270, 4600),
    "pass": bed("pass", 1.53, 3.35, 0.42, 190),
    "passing": bed("car", 0, 2, 0.29, 63, 3100),
    "beep": hit("reverse", 0, 0.57, 710, 3600),
    "bell": chime([(0, 879, 1), (0.16, 659, 0.74)]),
})

farm = bank("field", {
    "block": bed("tractor", 0, 4.93, 0.77, 55, 4600),
    "work": even(bed("thresher", 6.32, 13.82, 1.28, 33, 1800)),
    "diesel": combustion(1800),
    "reel": bed("cutter", 0, 8.9, 1.25, 238),
    "dry": even(bed("straw", 1.95, 6.88, 0.81, 490, 10900)),
    "crop": even(bed("stalks", 0, 11.98, 1.93, 328)),
    "pour": even(bed("grain", 0.4, 13.6, 2.4, 137)),
    "lark": hit("meadow", 19.89, 23.59, 1410, 9600, 0.17, 0.35),
    "wren": hit("meadow", 8.18, 11.84, 1250, 9500, 0.23, 0.21),
    "call": hit("meadow", 13.62, 18.01, 1050, 9300, 0.26, 0.39),
    "spill": hit("seeds", 0.02, 1.9, 200),
    "tread": tread(),
})
bus = bank("city", {
    "drive": stationary("pull", 0.06, [(0,49), (0.6,59), (1.15,69), (1.67,76)], 63),
    "open": stationary("pull", 2.32, [(0,78), (0.8,83), (1.6,89.5), (2.5,94), (3.1,97)], 88),
    "diesel": combustion(1200),
    "gearbox": bed("roof", 0, 1.63, 0.29, 85, 3700),
    "interior": bed("ribs", 0.1, 9.1, 1.6, 196, 6700),
    "charge": bed("coach", 0.12, 2.45, 0.38, 250, 6800),
    "squeal": bed("brakes", 0.16, 1.32, 0.19, 650, 4000),
    "piston": bed("suspension", 0.19, 1.13, 0.19, 150),
    "seal": hit("latch", 1.02, 1.59, 39),
    "hinge": hit("opening", 0, 1.3, 110, 6400),
    "step": hit("boots", 0.78, 1.2, 96, 5400),
    "heel": hit("boots", 2.49, 2.9, 94, 5500),
    "sole": hit("shoes", 1.072, 1.48, 91, 5150),
    "shuffle": hit("shoes", 1.81, 2.41, 98, 5500),
    "express": bed("rail", 1.33, 4.5, 0.63, 80, 4600),
    "hello": hit("horn", 0, 0.99, 145),
    "threshold": threshold(),
    "voices": bed("queue", 0, 7.6, 1.2, 155, 8400),
    "wind": bed("wind", 4.5, 10.1, 0.9, 55, 3900),
    "pavement": hit("tile", 0.005, 0.37, 115, 8200),
})
bike = bank("bangkok", {
    "low": bed("low", 0, 4, 0.44, 35, 1700),
    "cruise": bed("intake", 4.1, 6.76, 0.49, 45, 5600),
    "pipe": stationary("wide", 0.735, [(0,83), (0.11,75.2), (0.211,67.3), (0.36,58.8), (0.53,49.5), (0.65,43.7)], 64),
    "roar": stationary("exhaust", 1.35, [(0,35.6), (0.94,40.5), (1.74,44.9), (2.64,50)], 44, 95, 8400),
    "pulse": combustion(7200, True),
    "coast": overrun(),
    "chain": bed("chain", 7.55, 10.77, 0.46, 1570, 9600),
    "shield": bed("visor", 0.1, 14.3, 1.8, 427, 13000),
    "wind": buffeting(),
    "rubber": bed("slick", 2.25, 5.31, 0.73, 99),
    "spray": even(bed("shower", 5.2, 13.3, 1.1, 1180)),
    "rush": bed("train", 1.38, 4.45, 0.62, 70, 6500),
    "track": bed("rail", 1.33, 4.5, 0.63, 80),
    "crossing": chime([(0, 1032, 1), (0.018, 713, 0.87)]),
    "metro": bed("train", 0.95, 4.65, 0.69, 53, 1600),
    "thunder": hit("storm", 0.012, 6.34, 32, 800, 0.08, 0.81),
    "scooter": even(bed("scooter", 0, 4.5, 0.54, 95, 11200)),
})
ambience("field", [("meadow", -28, 110, 1500, 0), ("wind", -22, 82, 6100, 2), ("wheat", -19, 265, 9600, 11)])
ambience("city", [("street", -18, 68, 9600, 0), ("square", -29, 212, 7600, 3), ("pavement", -28, 144, 4600, 7)])
ambience("bangkok", [("rain", -19, 120, 9700, 0), ("avenue", -21, 67, 4700, 4), ("shower", -24, 350, 13000, 13)])

CUES.write_text(json.dumps({
    "start": start, "shared": shared, "field": farm, "city": bus, "bangkok": bike
}, indent=2) + "\n")
