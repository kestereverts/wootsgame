"""Small offline sampler, synthesizers and stereo mix desk. Pitches are MIDI notes."""

from fractions import Fraction
from functools import lru_cache

import numpy as np
from scipy import ndimage, signal

from studio import RATE, band, db, envelope, export, fade, frames, recordings, rms

TAU = np.pi * 2
PITCH = {"C": 0, "C#": 1, "D": 2, "D#": 3, "E": 4, "F": 5, "F#": 6, "G": 7,
         "G#": 8, "A": 9, "A#": 10, "B": 11}
# Attack, release, low and high cut, stage position and room send.
PATCH = {
    "felt":     (0.004, 0.77, 52,  3400, -0.07, 0.37),
    "harp":     (0.008, 0.52, 71,  4730,  0.28, 0.41),
    "vibes":    (0.006, 0.41, 96,  5900, -0.26, 0.39),
    "cello":    (0.40,  0.66, 63,  2600,  0.18, 0.42),
    "viola":    (0.59,  0.69, 92,  2750, -0.21, 0.45),
    "violin":   (0.76,  0.71, 171, 3560, -0.37, 0.55),
    "clarinet": (0.103, 0.24, 178, 3470,  0.16, 0.38),
    "pluck":    (0.004, 0.18, 113, 6100, -0.22, 0.28),
    "bass":     (0.004, 0.12, 39,  3700,  0.01, 0.09),
    "pad":      (0.56,  0.82, 93,  2300,  0.03, 0.42),
    "tine":     (0.005, 0.26, 86,  4200,  0.07, 0.28),
    "glass":    (0.003, 0.32, 217, 7200, -0.14, 0.34),
    "reed":     (0.018, 0.16, 97,  4200,  0.08, 0.23),
    "sub":      (0.009, 0.11, 34,  1350,  0,    0.014),
}
TUNE = {"harp": -10, "felt": 3, "clarinet": 3}
STRINGS = ("cello", "viola", "violin")
players, drums = {}, {}
for key, data in recordings("players"):
    instrument, pitch = key.split("-")
    if instrument in PATCH:
        octave = int(pitch[-1]) + (1 if instrument == "harp" else 2)
        midi = PITCH[pitch[:-1]] + octave * 12
        players.setdefault(instrument, {})[midi] = data
    else:
        drums[key] = data


def timebase(seconds):
    return np.arange(frames(seconds)) / RATE


def synth(voice, note):
    hz = 440 * 2 ** ((note - 69) / 12)
    t = timebase(6 if voice == "pad" else 3.5)
    phase = TAU * hz * t
    if voice == "pad":
        def bow(side):
            a = phase * (1 + side * 0.0026) + 0.22 * np.sin(2.23 * t + side)
            b = phase * (1 - side * 0.0038) + 0.12 * np.sin(3.43 * t)
            return (np.sin(a) + 0.69 * np.sin(b) + 0.53 * np.sin(2 * b) + 0.21 * np.sin(3 * a)
                    + 0.13 * np.sin(4 * a + 0.71 * np.sin(1.61 * t)) + 0.098 * np.sin(7 * b))
        return np.stack([bow(-1), bow(1)], axis=1)
    if voice == "sub":
        shape = np.sin(phase + 0.11 * np.sin(2 * phase)) + 0.27 * np.sin(phase * 2.003)
        x = np.tanh((1.6 + 1.4 * np.exp(-8 * t)) * (shape + 0.18 * np.sin(3 * phase)))
        x *= 0.49 + 0.51 * np.exp(-3.1 * t)
    elif voice == "reed":
        def lead(side):
            a = phase * (1 + 0.002 * side) + 0.16 * np.sin(31.3 * t + side) * (1 - np.exp(-4 * t))
            return sum(np.sin(h * a) / h ** 1.16 for h in range(1, 13))
        return envelope(np.stack([lead(-1), lead(1)], axis=1), 0.51 + 0.49 * np.exp(-5 * t))
    elif voice == "glass":
        attack = 1.84 * np.exp(-14 * t) * np.sin(phase * 3.003)
        x = np.sin(phase + attack) * np.exp(-3.25 * t) + 0.34 * np.sin(2.01 * phase) * np.exp(-6 * t)
    else:
        mod = 0.98 * np.exp(-3.9 * t) * np.sin(phase * 2.007 + 0.48)
        x = np.sin(phase + mod) * np.exp(-1.43 * t)
        x += 0.28 * np.sin(2.002 * phase + 1.12 * mod) * np.exp(-2.33 * t)
        x += 0.18 * np.sin(8.102 * phase) * np.exp(-36 * t)
    return np.stack([x, x], axis=1)


def stretch(data, rate):
    ratio = Fraction(1 / rate).limit_denominator(1200)
    return signal.resample_poly(data, ratio.numerator, ratio.denominator, axis=0)


def prepare(data, low, high):
    audio = band(data, low, high).astype(np.float32)
    blocks = len(audio) // 2205
    power = (audio[:blocks * 2205] ** 2).reshape(blocks, -1).mean(axis=1)
    return audio / max(np.sqrt(power.max()), 0.03 * np.max(np.abs(audio)))


@lru_cache(maxsize=112)
def tone(voice, pitch):
    _, _, low, high, _, _ = PATCH[voice]
    if voice in players:
        bank = players[voice]
        root = min(bank, key=lambda x: abs(x - pitch))
        rate = 2 ** ((pitch - root - TUNE.get(voice, 0) / 100) / 12)
        raw = stretch(bank[root], rate)
    else:
        raw = synth(voice, pitch)
    return prepare(raw, low, high)


@lru_cache(maxsize=64)
def drum(key, rate):
    return prepare(stretch(drums[key], rate), 52, 15000)


def hall(signal_in, seconds, seed):
    rng = np.random.default_rng(seed)
    t = timebase(seconds)
    impulse = np.zeros((len(t), 2))
    for low, high, decay, gain in [(110, 746, 1, 1), (746, 3200, 0.81, 0.68), (3200, 10000, 0.46, 0.29)]:
        hiss = band(rng.normal(size=impulse.shape), low, high)
        impulse += envelope(hiss, gain * np.exp(-6.9 * t / (seconds * decay)))
    impulse = fade(impulse, 0.047, 0.1)
    impulse /= np.sqrt((impulse ** 2).sum(axis=0))
    impulse = np.pad(impulse, ((frames(0.026), 0), (0, 0)))
    for i, second in enumerate((0.022, 0.037, 0.055, 0.072, 0.095)):
        impulse[frames(second), i % 2] += 0.26 - 0.034 * i
    send = signal_in * 0.76 + signal_in[:, ::-1] * 0.24
    return signal.oaconvolve(send, impulse.astype("f"), axes=0)[:len(signal_in)]


class Score:
    def __init__(self, bars, bpm, seed, room, drift=0):
        self.bars = bars
        self.beat = 60 / bpm
        self.seed = seed
        self.room = room
        self.drift = drift
        self.random = np.random.default_rng(seed)
        self.length = frames(self.beat * bars * 4)
        self.music = np.zeros((self.length + frames(8), 2), dtype="f")
        self.send = np.zeros_like(self.music)
        self.rhythm = np.zeros_like(self.music)
        self.pump = np.ones(len(self.music), dtype="f")

    def place(self, data, at, volume, pan, send, percussion=False):
        start = frames(at)
        if start < 0:
            start += self.length
        data = data[:len(self.music) - start]
        stereo = data * (volume * np.sqrt([1 - pan, 1 + pan]))
        dest = self.rhythm if percussion else self.music
        dest[start:start + len(data)] += stereo
        if send:
            self.send[start:start + len(data)] += send * stereo

    def note(self, voice, beat, pitch, beats, level=1, pan=None, echo=0):
        if not level:
            return
        attack, release, _, _, position, send = PATCH[voice]
        duration = self.beat * beats
        sample = tone(voice, pitch)
        start = self.beat * beat
        start += self.drift * (0.7 * np.sin(beat * 0.77) + 0.31 * np.sin(beat * 2.11))
        human = self.random.normal(0, 0.008 if self.drift else 0.002)
        if voice in STRINGS or voice == "pad":
            start -= attack * 0.46
            duration += attack * 0.35
        length = min(len(sample), frames(duration + release))
        hold = fade(sample[:length], min(attack, duration * 0.42), min(release, length / RATE * 0.46))
        if voice in STRINGS or voice == "clarinet":
            hold = envelope(hold, 0.74 + 0.26 * np.sin(np.linspace(0, np.pi, length)))
        gain = level * self.random.uniform(0.954, 1.043)
        x = position if pan is None else pan
        if voice in ("felt", "harp", "vibes"):
            x += np.clip((pitch - 63) * 0.009, -0.21, 0.21)
        self.place(hold, start + human, gain, x, send)
        if echo:
            for j in range(1, 4):
                self.place(hold, start + j * 0.75 * self.beat, gain * echo ** j, 0.61 * (-1) ** j, send)

    def kit(self, name, beat, level, pan=0, rate=1, send=0.11):
        audio = fade(drum(name, rate), 0.001, 0.047)
        self.place(audio, self.beat * beat, level, pan, send, True)

    def finish(self, name, target=-17.8):
        result = self.music
        result += hall(self.send, self.room, self.seed)
        result *= self.pump[:, None]
        result += self.rhythm
        # Print the reverb tails and pickups across the bar line at the loop point.
        result[:len(result) - self.length] += result[self.length:]
        result = band(np.concatenate([result[self.length - RATE:self.length], result[:self.length]]),
                      31, 17000)[RATE:].astype("f")
        bins = frames(0.25)
        power = np.mean(result[:len(result) // bins * bins].reshape(-1, bins * 2) ** 2, axis=1)
        gain = (np.maximum(ndimage.gaussian_filter1d(power, 2.6, mode="wrap"), 0.01) / power.mean()) ** -0.21
        result *= np.interp(np.arange(len(result)) / bins - 0.5, np.arange(len(gain)), gain,
                            period=len(gain)).astype("f")[:, None]
        result *= db(target) / rms(result)
        result = fade(np.tanh(result * 1.31) * 0.81, 0.006, 0.008)
        export(f"{name}.mp3", result, bitrate="192k")
        print(name, round(self.length / RATE, 2), "s", round(float(20*np.log10(rms(result))), 2), "dB RMS", flush=True)
