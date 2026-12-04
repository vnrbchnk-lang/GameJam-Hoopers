#!/usr/bin/env python3
"""
ОМСК 347 — генератор оригинального саундтрека и звуковых эффектов.
Всё синтезируется с нуля: ни одного стороннего сэмпла.
Запуск: python3 tools/make_audio.py
"""
from __future__ import annotations

import math
import os
import subprocess
import wave
from dataclasses import dataclass

import numpy as np

SR = 44100
OUT = os.path.join(os.path.dirname(__file__), "..", "src", "assets", "audio")
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(20261204)

NOTE = {
    "C": 0, "C#": 1, "Db": 1, "D": 2, "D#": 3, "Eb": 3, "E": 4, "F": 5,
    "F#": 6, "Gb": 6, "G": 7, "G#": 8, "Ab": 8, "A": 9, "A#": 10, "Bb": 10, "B": 11,
}


def freq(name: str) -> float:
    if name.endswith("0") or name[-1].isdigit():
        # например A4
        pitch = name[:-1]
        octave = int(name[-1])
    else:
        pitch, octave = name, 4
    return 440.0 * (2 ** ((NOTE[pitch] + (octave - 4) * 12 - 9) / 12))


def n_samples(dur: float) -> int:
    return max(1, int(dur * SR))


def t_axis(dur: float) -> np.ndarray:
    return np.arange(n_samples(dur), dtype=np.float32) / SR


def adsr(n: int, a=0.01, d=0.1, s=0.7, r=0.2) -> np.ndarray:
    env = np.ones(n, dtype=np.float32)
    ai = min(n, max(1, int(a * SR)))
    di = min(n - ai, max(1, int(d * SR)))
    ri = min(n, max(1, int(r * SR)))
    env[:ai] = np.linspace(0, 1, ai, dtype=np.float32)
    if di > 0:
        env[ai:ai + di] = np.linspace(1, s, di, dtype=np.float32)
    env[ai + di:n - ri] = s
    if ri > 0:
        env[n - ri:] = np.linspace(env[n - ri - 1] if n - ri - 1 >= 0 else s, 0, ri, dtype=np.float32)
    return env


def sine(f: float, dur: float, phase=0.0) -> np.ndarray:
    t = t_axis(dur)
    return np.sin(2 * np.pi * f * t + phase).astype(np.float32)


def saw(f, dur: float, harmonics=14) -> np.ndarray:
    t = t_axis(dur)
    out = np.zeros_like(t)
    nyq = SR * 0.45
    if np.ndim(f) == 0:
        for k in range(1, harmonics + 1):
            if float(f) * k > nyq:
                break
            out += (1.0 / k) * np.sin(2 * np.pi * float(f) * k * t)
    else:
        f = np.asarray(f, dtype=np.float32)
        phase = 2 * np.pi * np.cumsum(f) / SR
        for k in range(1, harmonics + 1):
            if float(np.mean(f)) * k > nyq:
                break
            out += (1.0 / k) * np.sin(phase * k)
    return (out * 0.5).astype(np.float32)


def square(f: float, dur: float, harmonics=11) -> np.ndarray:
    t = t_axis(dur)
    out = np.zeros_like(t)
    nyq = SR * 0.45
    for k in range(1, harmonics + 1, 2):
        if f * k > nyq:
            break
        out += (1.0 / k) * np.sin(2 * np.pi * f * k * t)
    return (out * 0.55).astype(np.float32)


def triangle(f: float, dur: float) -> np.ndarray:
    t = t_axis(dur)
    return (2 / np.pi * np.arcsin(np.sin(2 * np.pi * f * t))).astype(np.float32)


def noise(dur: float) -> np.ndarray:
    return rng.standard_normal(n_samples(dur)).astype(np.float32) * 0.5


def fft_filter(x: np.ndarray, cutoff: float, kind="low") -> np.ndarray:
    if len(x) == 0:
        return x
    spec = np.fft.rfft(x)
    freqs = np.fft.rfftfreq(len(x), 1 / SR)
    if kind == "low":
        mask = 1 / (1 + (freqs / max(1.0, cutoff)) ** 4)
    elif kind == "high":
        mask = 1 / (1 + (cutoff / np.maximum(1.0, freqs)) ** 4)
    elif kind == "band":
        lo, hi = cutoff
        mask = 1 / (1 + (freqs / hi) ** 4) * 1 / (1 + (lo / np.maximum(1.0, freqs)) ** 4)
    else:
        mask = np.ones_like(freqs)
    return np.fft.irfft(spec * mask, len(x)).astype(np.float32)


def place(dst: np.ndarray, t: float, sig: np.ndarray, gain=1.0, pan=0.0) -> None:
    i = int(t * SR)
    if i < 0:
        sig = sig[-i:]
        i = 0
    if i >= dst.shape[1]:
        return
    n = min(len(sig), dst.shape[1] - i)
    if n <= 0:
        return
    # equal-power pan, +1 => right
    ang = (pan + 1) * math.pi / 4
    dst[0, i:i + n] += sig[:n] * gain * math.cos(ang)
    dst[1, i:i + n] += sig[:n] * gain * math.sin(ang)


def fftconvolve(x: np.ndarray, h: np.ndarray) -> np.ndarray:
    n = len(x) + len(h) - 1
    size = 1 << (n - 1).bit_length()
    X = np.fft.rfft(x, size)
    H = np.fft.rfft(h, size)
    y = np.fft.irfft(X * H, size)[:len(x)]
    return y.astype(np.float32)


def make_ir(seconds=2.2, decay=3.0) -> np.ndarray:
    n = n_samples(seconds)
    t = np.arange(n, dtype=np.float32) / SR
    ir = rng.standard_normal(n).astype(np.float32)
    ir *= np.exp(-t * decay)[:n]
    ir[: int(0.012 * SR)] *= np.linspace(0, 1, int(0.012 * SR), dtype=np.float32)
    ir = fft_filter(ir, 6000)
    return ir / (np.max(np.abs(ir)) + 1e-9) * 0.55


@dataclass
class Mix:
    seconds: float
    send: float = 0.2

    def __post_init__(self):
        self.n = n_samples(self.seconds)
        self.dry = np.zeros((2, self.n), dtype=np.float32)
        self.wet = np.zeros((2, self.n), dtype=np.float32)
        self.ir = make_ir()

    def add(self, t, sig, gain=1.0, pan=0.0, send=None):
        s = self.send if send is None else send
        tmp = np.zeros((2, len(sig)), dtype=np.float32)
        place(tmp, 0, sig, gain, pan)
        i = int(t * SR)
        if i < 0:
            tmp = tmp[:, -i:]
            i = 0
        if i >= self.n:
            return
        n = min(tmp.shape[1], self.n - i)
        if n <= 0:
            return
        self.dry[:, i:i + n] += tmp[:, :n]
        self.wet[:, i:i + n] += tmp[:, :n] * s

    def render(self):
        out = self.dry.copy()
        for ch in range(2):
            out[ch] += fftconvolve(self.wet[ch], self.ir)[: self.n] * 0.9
        return out


# ----------------------------- instruments -----------------------------

def rhodes(f: float, dur: float, gain=1.0) -> np.ndarray:
    t = t_axis(dur)
    env = np.exp(-t * (2.2 + 1.8 / max(0.2, dur))).astype(np.float32)
    carrier = np.sin(2 * np.pi * f * t)
    mod = np.sin(2 * np.pi * f * 2.0 * t) * 0.18
    body = np.sin(2 * np.pi * f * 0.5 * t) * 0.18
    sig = (carrier + mod + body) * env
    sig[: int(0.004 * SR)] *= np.linspace(0, 1, int(0.004 * SR), dtype=np.float32)
    return (sig * gain).astype(np.float32)


def accordion(f: float, dur: float, gain=1.0) -> np.ndarray:
    t = t_axis(dur)
    vib = 1 + 0.0025 * np.sin(2 * np.pi * 5.1 * t)
    sig = np.zeros_like(t)
    for det in (-0.004, 0.0, 0.004):
        sig += saw(f * (1 + det) * vib, dur, harmonics=12) * 0.33
    sig += sine(f * 2, dur) * 0.1
    sig = fft_filter(sig, 2600)
    env = adsr(n_samples(dur), a=0.045, d=0.15, s=0.72, r=0.18)
    trem = 1 + 0.045 * np.sin(2 * np.pi * 5.4 * t)
    return (sig * env * trem * gain).astype(np.float32)


def pad(f: float, dur: float, gain=1.0) -> np.ndarray:
    t = t_axis(dur)
    sig = np.zeros_like(t)
    for det in (-0.006, -0.002, 0.002, 0.006):
        sig += saw(f * (1 + det), dur, harmonics=10) * 0.25
    sig = fft_filter(sig, 1300)
    env = adsr(n_samples(dur), a=0.35, d=0.4, s=0.75, r=0.7)
    return (sig * env * gain).astype(np.float32)


def bass(f: float, dur: float, gain=1.0) -> np.ndarray:
    t = t_axis(dur)
    sig = sine(f, dur) * 0.75 + triangle(f, dur) * 0.25
    sig += sine(f * 2, dur) * 0.12
    sig = np.tanh(sig * 1.3).astype(np.float32)
    env = adsr(n_samples(dur), a=0.008, d=0.12, s=0.55, r=0.15)
    return (sig * env * gain).astype(np.float32)


def pluck(f: float, dur: float, gain=1.0) -> np.ndarray:
    t = t_axis(dur)
    sig = np.zeros_like(t)
    for k, a in ((1, 1.0), (2, 0.3), (3, 0.16), (4, 0.08), (5, 0.04)):
        sig += a * np.sin(2 * np.pi * f * k * t) * np.exp(-t * (8 + k * 5))
    sig = fft_filter(sig, 3200)
    env = np.exp(-t * 7).astype(np.float32)
    return (sig * env * gain).astype(np.float32)


def kick(gain=1.0) -> np.ndarray:
    dur = 0.42
    t = t_axis(dur)
    f = 112 * np.exp(-t * 26) + 43
    phase = 2 * np.pi * np.cumsum(f) / SR
    sig = np.sin(phase) * np.exp(-t * 8)
    sig[: int(0.02 * SR)] += rng.standard_normal(int(0.02 * SR)).astype(np.float32) * 0.25
    return (np.tanh(sig * 1.5) * gain).astype(np.float32)


def snare(gain=1.0) -> np.ndarray:
    dur = 0.24
    t = t_axis(dur)
    n = fft_filter(noise(dur), (1200, 7000), "band")
    tone = sine(182, dur) * 0.25
    env = np.exp(-t * 18).astype(np.float32)
    return ((n * 0.8 + tone) * env * gain).astype(np.float32)


def brush(gain=1.0) -> np.ndarray:
    dur = 0.32
    t = t_axis(dur)
    n = fft_filter(noise(dur), (2500, 9000), "band")
    env = (np.exp(-t * 9) * (1 - np.exp(-t * 80))).astype(np.float32)
    return (n * env * gain).astype(np.float32)


def hat(gain=1.0) -> np.ndarray:
    dur = 0.07
    t = t_axis(dur)
    n = fft_filter(noise(dur), 7000, "high")
    return (n * np.exp(-t * 55) * gain).astype(np.float32)


def shaker(gain=1.0) -> np.ndarray:
    dur = 0.11
    t = t_axis(dur)
    n = fft_filter(noise(dur), (4000, 10000), "band")
    env = (1 - np.exp(-t * 120)) * np.exp(-t * 28)
    return (n * env * gain).astype(np.float32)


def rim(gain=1.0) -> np.ndarray:
    dur = 0.09
    t = t_axis(dur)
    sig = sine(1180, dur) * 0.6 + fft_filter(noise(dur), 3000, "high") * 0.35
    return (sig * np.exp(-t * 40) * gain).astype(np.float32)


def clank(gain=1.0) -> np.ndarray:
    dur = 0.45
    t = t_axis(dur)
    sig = np.zeros_like(t)
    for f, a in ((420, 0.5), (873, 0.3), (1520, 0.2), (2140, 0.1)):
        sig += a * np.sin(2 * np.pi * f * t + rng.random() * 6)
    sig = sig * np.exp(-t * 9) + fft_filter(noise(dur), 5000, "high") * np.exp(-t * 30) * 0.4
    return (sig * gain).astype(np.float32)


def tram_bell(gain=1.0) -> np.ndarray:
    dur = 1.2
    t = t_axis(dur)
    sig = np.sin(2 * np.pi * 1420 * t) * np.exp(-t * 4.2)
    sig += np.sin(2 * np.pi * 2110 * t) * np.exp(-t * 6.5) * 0.35
    sig += np.sin(2 * np.pi * 710 * t) * np.exp(-t * 3.2) * 0.2
    return (sig * gain).astype(np.float32)


def horn(f=392.0, dur=0.7, gain=1.0) -> np.ndarray:
    t = t_axis(dur)
    sig = square(f, dur, 8) * 0.4 + square(f * 1.26, dur, 8) * 0.32
    sig += saw(f, dur, 6) * 0.15
    sig = fft_filter(sig, 1800)
    env = adsr(n_samples(dur), a=0.01, d=0.05, s=0.85, r=0.09)
    return (np.tanh(sig * 1.3) * env * gain).astype(np.float32)


# ----------------------------- composition -----------------------------


def chord_notes(name: str, octave=3) -> list[float]:
    table = {
        "Am7": ["A", "C", "E", "G"],
        "Fmaj7": ["F", "A", "C", "E"],
        "Cmaj7": ["C", "E", "G", "B"],
        "G6": ["G", "B", "D", "E"],
        "Dm7": ["D", "F", "A", "C"],
        "E7": ["E", "G#", "B", "D"],
        "Dm": ["D", "F", "A"],
        "Bb": ["Bb", "D", "F"],
        "F": ["F", "A", "C"],
        "C": ["C", "E", "G"],
        "Am": ["A", "C", "E"],
        "G": ["G", "B", "D"],
    }
    return [freq(f"{n}{octave}") for n in table[name]]


CITY_PROG = ["Am7", "Fmaj7", "Cmaj7", "G6", "Am7", "Dm7", "E7", "Am7"]
BRIDGE_PROG = ["Dm", "Bb", "F", "C", "Dm", "Bb", "C", "Dm"]
LEFT_PROG = ["Am", "F", "C", "G", "Am", "Dm", "E7", "Am"]


def city_track() -> np.ndarray:
    bpm = 90
    beat = 60 / bpm
    bar = beat * 4
    bars = 24
    tail = 3.0
    mix = Mix(bars * bar + tail, send=0.28)

    # Атмосфера.
    amb = fft_filter(noise(bars * bar + tail), 220)
    amb *= 0.11
    mix.add(0, amb, 0.18, -0.15, 0.1)
    wind = fft_filter(noise(bars * bar + tail), (200, 1200), "band")
    mix.add(0, wind * 0.035, 0.2, 0.2, 0.2)

    # Винил.
    for i in range(int((bars * bar + tail) * 7)):
        t = rng.random() * (bars * bar + tail)
        crackle = rng.standard_normal(60).astype(np.float32) * np.exp(-np.arange(60) / 16)
        mix.add(t, crackle, 0.012 + rng.random() * 0.02, rng.random() * 2 - 1, 0.02)

    melody_motif = [0, 3, 7, 5, 3, 2, 0, -2]
    for b in range(bars):
        ch_name = CITY_PROG[b % 8]
        ch = chord_notes(ch_name, 3)
        root = ch[0] / 2
        t0 = b * bar
        # Pad.
        for j, f in enumerate(ch):
            mix.add(t0, pad(f, bar * 0.95), 0.055, -0.25 + j * 0.16, 0.45)
        # Bass.
        mix.add(t0, bass(root, beat * 1.15), 0.3, -0.1, 0.08)
        mix.add(t0 + beat * 1.5, bass(root * 1.5, beat * 0.7), 0.18, -0.1, 0.08)
        mix.add(t0 + beat * 2.5, bass(root, beat * 1.0), 0.22, -0.1, 0.08)
        # Rhodes.
        if b >= 2:
            mix.add(t0 + beat * 0.5, rhodes(ch[2], beat * 1.0), 0.12, 0.25, 0.35)
            mix.add(t0 + beat * 2.5, rhodes(ch[3] if len(ch) > 3 else ch[2], beat * 1.0), 0.1, 0.3, 0.35)
        # Drums.
        if 4 <= b < 22:
            mix.add(t0, kick(), 0.5, -0.05, 0.1)
            mix.add(t0 + beat * 2, kick(), 0.42, -0.05, 0.1)
            mix.add(t0 + beat, brush(), 0.26, 0.1, 0.2)
            mix.add(t0 + beat * 3, brush(), 0.3, 0.1, 0.2)
            for k in range(8):
                mix.add(t0 + beat * k * 0.5, hat(), 0.12 + (0.04 if k % 2 else 0), 0.3, 0.05)
        # Мелодия.
        if 4 <= b < 23:
            for k, deg in enumerate(melody_motif):
                if b >= 16 and k % 2 == 1:
                    continue
                if b >= 20 and k < 2:
                    continue
                semis = [0, 2, 3, 5, 7, 8, 10, 12][deg % 8]
                base = freq("A4")
                f = base * (2 ** (semis / 12))
                if b % 8 in (4, 5):
                    f *= 1.0
                elif b % 8 in (6, 7):
                    f *= 2 ** (1 / 12)
                t = t0 + beat * (k * 0.5 + (0.0 if k < 4 else 0.1))
                mix.add(t, accordion(f, beat * 1.25), 0.13, 0.18, 0.3)
    # Контрапункт.
    for b in range(12, 20):
        t0 = b * bar
        f = freq("E5") * (2 ** ((b % 4) / 12))
        mix.add(t0 + beat * 2, accordion(f, beat * 2.2), 0.055, 0.1, 0.4)
    # Дальний трамвай.
    mix.add(8 * bar + beat * 2, tram_bell(), 0.04, 0.35, 0.65)
    mix.add(18 * bar + beat * 3, tram_bell(), 0.028, -0.4, 0.65)
    # Финал: оставить воздух.
    return finish_loop(mix.render(), bars * bar)


def bridge_track() -> np.ndarray:
    bpm = 76
    beat = 60 / bpm
    bar = beat * 4
    bars = 16
    tail = 4.0
    mix = Mix(bars * bar + tail, send=0.42)

    wind = fft_filter(noise(bars * bar + tail), (120, 900), "band")
    env = 0.55 + 0.45 * np.sin(np.linspace(0, 8 * np.pi, len(wind)))
    mix.add(0, (wind * env * 0.08), 0.28, -0.25, 0.3)
    sub = fft_filter(noise(bars * bar + tail), 90)
    mix.add(0, sub * 0.12, 0.18, 0, 0.1)

    for b in range(bars):
        ch_name = BRIDGE_PROG[b % 8]
        ch = chord_notes(ch_name, 3)
        root = ch[0] / 2
        t0 = b * bar
        for j, f in enumerate(ch):
            mix.add(t0, pad(f, bar * 1.05), 0.05, -0.3 + j * 0.2, 0.55)
        mix.add(t0, bass(root, bar * 0.9), 0.12, 0, 0.1)
        # Арпеджио.
        for k in range(8):
            f = ch[(k + b) % len(ch)] * (2 if k % 4 == 2 else 1)
            mix.add(t0 + beat * k * 0.5, pluck(f, 0.55), 0.05, 0.3, 0.45)
        if b >= 4:
            mix.add(t0, kick(), 0.22, -0.05, 0.15)
            mix.add(t0 + beat * 2, shaker(0.5), 0.12, 0.25, 0.2)
        if b in (4, 6, 8, 10, 12, 14):
            mix.add(t0 + beat * 2, rim(0.5), 0.08, 0.2, 0.2)
    # Одинокая мелодия.
    melody = [
        (4, "D5", 2), (4.75, "F5", 1), (5.5, "A5", 2), (6.5, "G5", 1),
        (8, "F5", 2), (8.75, "E5", 1), (9.5, "D5", 2), (10.5, "C5", 1),
        (12, "D5", 2), (12.75, "F5", 1), (13.5, "A5", 2), (14.5, "C6", 1),
    ]
    for b, note, beats in melody:
        mix.add(b * bar + beat * (b % 1), accordion(freq(note), beat * beats), 0.08, 0.2, 0.55)
    # Радиопомехи.
    for i in range(10):
        t = rng.random() * bars * bar
        mix.add(t, noise(0.12) * np.exp(-np.arange(n_samples(0.12)) / (0.03 * SR)), 0.015, rng.random() * 2 - 1, 0.1)
    return finish_loop(mix.render(), bars * bar)


def left_track() -> np.ndarray:
    bpm = 96
    beat = 60 / bpm
    bar = beat * 4
    bars = 20
    tail = 3.0
    mix = Mix(bars * bar + tail, send=0.26)

    amb = fft_filter(noise(bars * bar + tail), 180)
    mix.add(0, amb * 0.08, 0.15, 0, 0.1)
    for b in range(bars):
        ch_name = LEFT_PROG[b % 8]
        ch = chord_notes(ch_name, 3)
        root = ch[0] / 2
        t0 = b * bar
        for j, f in enumerate(ch):
            mix.add(t0, pad(f, bar * 0.9), 0.045, -0.25 + j * 0.15, 0.35)
        # Грязный бас.
        for k in (0, 1.5, 2.5, 3.5):
            if k == 3.5 and b % 2:
                continue
            mix.add(t0 + beat * k, bass(root if k != 2.5 else root * 1.5, beat * 0.55), 0.26, -0.05, 0.06)
        # Индустриальная перкуссия.
        mix.add(t0, kick(0.9), 0.45, 0, 0.08)
        if b % 2 == 1:
            mix.add(t0 + beat * 2.5, kick(0.6), 0.25, 0, 0.08)
        mix.add(t0 + beat, snare(0.8), 0.16, 0.1, 0.15)
        mix.add(t0 + beat * 3, snare(0.8), 0.18, 0.1, 0.15)
        for k in range(4):
            mix.add(t0 + beat * k, hat(0.5), 0.09, 0.3, 0.04)
        if b in (2, 5, 9, 13, 17):
            mix.add(t0 + beat * 2, clank(0.7), 0.08, -0.3, 0.2)
        if b >= 4:
            mix.add(t0 + beat * 0.5, rhodes(ch[1], beat * 0.9), 0.07, 0.25, 0.25)
    # Мелодия.
    motif = ["A4", "C5", "E5", "D5", "C5", "A4", "G4", "A4"]
    for b in range(4, 19):
        if b in (7, 15):
            continue
        for k, note in enumerate(motif):
            if k > 4 and b % 2 == 0:
                continue
            mix.add(
                b * bar + beat * (k * 0.75),
                accordion(freq(note), beat * 0.9),
                0.09,
                0.2,
                0.25,
            )
    return finish_loop(mix.render(), bars * bar)


def finish_loop(stereo: np.ndarray, loop_seconds: float) -> np.ndarray:
    n = n_samples(loop_seconds)
    loop = stereo[:, :n].copy()
    tail = stereo[:, n:]
    if tail.shape[1] > 0:
        m = min(loop.shape[1], tail.shape[1])
        loop[:, :m] += tail[:, :m]
        if tail.shape[1] > m:
            loop[:, : min(loop.shape[1], tail.shape[1] - m)] += tail[:, m:m + loop.shape[1]]
    # Мягкая нормализация.
    rms = np.sqrt(np.mean(loop ** 2) + 1e-12)
    target = 0.115
    loop *= min(3.0, target / rms)
    peak = np.max(np.abs(loop)) + 1e-9
    if peak > 0.92:
        loop *= 0.92 / peak
    # Огибающая 8 мс, чтобы не было щелчка на стыке.
    fade = min(400, loop.shape[1] // 2)
    loop[:, :fade] *= np.linspace(0, 1, fade, dtype=np.float32)
    loop[:, -fade:] *= np.linspace(1, 0, fade, dtype=np.float32)
    return loop.astype(np.float32)


# ----------------------------- SFX -----------------------------


def sfx_engine() -> np.ndarray:
    dur = 4.0
    t = t_axis(dur)
    # Дизель: низкая пульсация + гармоники + шум.
    f = 36 + 2 * np.sin(2 * np.pi * 0.5 * t)
    phase = 2 * np.pi * np.cumsum(f) / SR
    sig = np.sign(np.sin(phase)) * 0.25
    sig += np.sin(phase * 2) * 0.18 + np.sin(phase * 3) * 0.08
    sig += fft_filter(noise(dur), 220) * 0.35
    sig += fft_filter(noise(dur), (800, 2600), "band") * 0.08
    sig *= 1 + 0.12 * np.sin(2 * np.pi * 3.1 * t)
    return normalize(sig, 0.7)


def sfx_wind() -> np.ndarray:
    dur = 8.0
    t = t_axis(dur)
    n = fft_filter(noise(dur), (120, 1600), "band")
    mod = 0.55 + 0.45 * np.sin(2 * np.pi * 0.09 * t + 1.2) * np.sin(2 * np.pi * 0.04 * t)
    return normalize(n * mod, 0.55)


def fit(x: np.ndarray, n: int) -> np.ndarray:
    if len(x) >= n:
        return x[:n]
    out = np.zeros(n, dtype=np.float32)
    out[:len(x)] = x
    return out


def fade_edges(x: np.ndarray, ms=15) -> np.ndarray:
    n = min(len(x) // 2, int(SR * ms / 1000))
    if n > 0:
        x = x.copy()
        x[:n] *= np.linspace(0, 1, n, dtype=np.float32)
        x[-n:] *= np.linspace(1, 0, n, dtype=np.float32)
    return x


def normalize(x: np.ndarray, peak=0.85) -> np.ndarray:
    m = np.max(np.abs(x))
    if m > 1e-9:
        x = x / m * peak
    return x.astype(np.float32)


def write_wav(path: str, stereo_or_mono: np.ndarray, sr=SR) -> None:
    if stereo_or_mono.ndim == 1:
        data = stereo_or_mono
        channels = 1
    else:
        channels = stereo_or_mono.shape[0]
        data = stereo_or_mono.T.reshape(-1)
    pcm = np.clip(data, -1, 1)
    pcm = (pcm * 32767).astype(np.int16)
    with wave.open(path, "wb") as w:
        w.setnchannels(channels)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes(pcm.tobytes())


def encode_mp3(wav_path: str, mp3_path: str, bitrate="112k") -> None:
    subprocess.run(
        ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", wav_path, "-codec:a", "libmp3lame", "-b:a", bitrate, mp3_path],
        check=True,
    )
    os.remove(wav_path)


def main() -> None:
    print("Рисую музыку…")
    for name, fn in (("city", city_track), ("bridge", bridge_track), ("left", left_track)):
        print("  ", name)
        stereo = fn()
        tmp = os.path.join(OUT, f"music-{name}.wav")
        write_wav(tmp, stereo)
        # Проверка уровней.
        peak = np.max(np.abs(stereo))
        rms = np.sqrt(np.mean(stereo ** 2))
        print(f"    peak={peak:.3f} rms={rms:.3f} sec={stereo.shape[1] / SR:.1f}")
        encode_mp3(tmp, os.path.join(OUT, f"music-{name}.mp3"), "112k")

    print("Синтезирую эффекты…")
    effects = {
        "engine": sfx_engine(),
        "wind": sfx_wind(),
        "horn": horn(392, 0.65, 0.85),
        "horn2": horn(330, 0.5, 0.7),
        "brake": normalize(fft_filter(noise(0.55), (700, 4200), "band") * np.exp(-t_axis(0.55) * 7), 0.6),
        "door": normalize(
            fft_filter(noise(0.45), (400, 3000), "band") * np.exp(-t_axis(0.45) * 5)
            + fit(sine(72, 0.2) * np.exp(-t_axis(0.2) * 20) * 0.5, n_samples(0.45)),
            0.65,
        ),
        "bell": normalize(
            np.sin(2 * np.pi * 1046 * t_axis(1.1)) * np.exp(-t_axis(1.1) * 5)
            + np.sin(2 * np.pi * 1568 * t_axis(1.1)) * np.exp(-t_axis(1.1) * 7) * 0.5,
            0.6,
        ),
        "coin": normalize(
            np.sin(2 * np.pi * 1568 * t_axis(0.6)) * np.exp(-t_axis(0.6) * 9)
            + np.sin(2 * np.pi * 2093 * t_axis(0.6)) * np.exp(-t_axis(0.6) * 12) * 0.6,
            0.55,
        ),
        "crash": normalize(
            fft_filter(noise(0.7), (80, 5000), "band") * np.exp(-t_axis(0.7) * 9)
            + fit(sine(60, 0.5) * np.exp(-t_axis(0.5) * 12) * 0.9, n_samples(0.7))
            + fft_filter(noise(0.7), 900, "low") * 0.5,
            0.95,
        ),
        "thud": normalize(
            sine(58, 0.45) * np.exp(-t_axis(0.45) * 10)
            + fit(fft_filter(noise(0.3), 300, "low") * np.exp(-t_axis(0.3) * 20) * 0.6, n_samples(0.45)),
            0.8,
        ),
        "skid": normalize(
            fft_filter(noise(1.1), (900, 5200), "band")
            * (0.4 + 0.6 * np.sin(np.linspace(0, 9 * np.pi, n_samples(1.1))) ** 2)
            * np.exp(-t_axis(1.1) * 1.2),
            0.55,
        ),
        "click": normalize(fft_filter(noise(0.06), 3000, "high") * np.exp(-t_axis(0.06) * 90), 0.35),
        "radio": normalize(
            fft_filter(noise(0.55), (500, 3500), "band") * 0.5
            + fit(sine(880, 0.12) * np.exp(-t_axis(0.12) * 12) * 0.4, n_samples(0.55)),
            0.35,
        ),
        "arrive": normalize(
            sum(pad(freq(n), 2.0, 1 / (i + 1)) for i, n in enumerate(["A3", "C4", "E4", "A4"])) * 0.4,
            0.6,
        ),
        "fail": normalize(
            sum(sine(freq(n), 1.4) * np.exp(-t_axis(1.4) * 1.8) * (0.9 - i * 0.2) for i, n in enumerate(["A3", "F3", "D3"])),
            0.6,
        ),
        "star": normalize(
            sum(sine(freq(n), 0.9) * np.exp(-t_axis(0.9) * 3) * 0.4 for n in ["C6", "E6", "G6"]),
            0.45,
        ),
        "whoosh": normalize(
            fft_filter(noise(0.5), (200, 2500), "band") * (1 - np.exp(-t_axis(0.5) * 20)) * np.exp(-t_axis(0.5) * 8),
            0.35,
        ),
    }
    for name, sig in effects.items():
        if name in ("engine", "wind"):
            sig = fade_edges(sig, 12)
        write_wav(os.path.join(OUT, f"{name}.wav"), sig)
    print("Готово:", OUT)


if __name__ == "__main__":
    main()
