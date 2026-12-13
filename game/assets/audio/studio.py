"""Common offline recording, mixing and export tools for woot's game."""

import json
import os
from pathlib import Path
import subprocess

import numpy as np
from scipy import signal

HERE = Path(__file__).resolve().parent
PUBLIC = Path(os.environ.get("WOOT_AUDIO_OUTPUT", HERE.parents[1] / "public" / "audio"))
CUES = Path(os.environ.get("WOOT_AUDIO_OUTPUT", HERE)) / "cues.json"
RATE = 44100


def frames(seconds):
    return round(RATE * seconds)


def recordings(name):
    raw = subprocess.check_output([
        "ffmpeg", "-v", "error", "-i", HERE / f"{name}.flac", "-f", "f32le", "-"
    ])
    data = np.frombuffer(raw, dtype="<f4").reshape(-1, 2)
    cursor = 0
    for key, entry in json.loads((HERE / f"{name}.json").read_text()).items():
        end = cursor + entry["frames"]
        yield key, data[cursor:end]
        cursor = end
    if cursor != len(data):
        raise ValueError(f"{name}: index and recording lengths disagree")


def export(name, data, rate=RATE, bitrate="192k"):
    PUBLIC.mkdir(parents=True, exist_ok=True)
    channels = 1 if data.ndim == 1 else data.shape[1]
    codec = ["-codec:a", "libmp3lame", "-b:a", bitrate] if name.endswith(".mp3") else [
        "-sample_fmt", "s16", "-compression_level", "8",
    ]
    if not np.all(np.isfinite(data)) or np.max(np.abs(data)) > 1:
        raise ValueError(f"{name}: invalid sample, check headroom")
    subprocess.run([
        "ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(rate), "-ac", str(channels),
        "-i", "-", "-map_metadata", "-1", "-fflags", "+bitexact", "-flags:a", "+bitexact",
        *codec, PUBLIC / name,
    ], input=data.astype("<f4").tobytes(), check=True)


def db(value):
    return 10 ** (value / 20)


def rms(data):
    return np.sqrt(np.mean(data ** 2))


def level(data, target=-19, peak=-1.5):
    return data * min(db(target) / rms(data), db(peak) / np.max(np.abs(data)))


def band(data, low=0, high=0, order=2):
    if low:
        data = signal.sosfilt(signal.butter(order, low, "high", fs=RATE, output="sos"), data, axis=0)
    if high:
        data = signal.sosfilt(signal.butter(order, high, "low", fs=RATE, output="sos"), data, axis=0)
    return data


def envelope(data, gain):
    return data * (gain[:, None] if data.ndim == 2 else gain)


def fade(data, attack, release):
    length = len(data)
    index = np.arange(length)
    a = np.minimum(1, index / max(1, frames(attack)))
    b = np.minimum(1, (length - 1 - index) / max(1, frames(release)))
    return envelope(data, np.sin(0.5 * np.pi * np.minimum(a, b)) ** 2)


def loop(data, overlap):
    n = frames(overlap)
    if not 0 < 2 * n < len(data):
        raise ValueError("Invalid loop overlap")
    theta = np.linspace(0, np.pi * 0.5, n)
    blend = envelope(data[-n:], np.cos(theta)) + envelope(data[:n], np.sin(theta))
    return np.concatenate([blend, data[n:-n]])
