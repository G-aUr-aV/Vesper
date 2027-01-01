"""Compose five arena themes from oscillators, plucked strings and noise.

Needs numpy and the ffmpeg command. Every track is written onto a ring: notes,
echoes and reverb that run past the last bar land on the first one, so the loop
has no seam. The file repeats its first second at the end. The game loops
inside that overlap, whatever padding a browser's MP3 decoder leaves in.

python tools/themes.py [shrine neon summit tide evenfall]
"""

import subprocess
import sys
from pathlib import Path

import numpy as np

S = 44100
OVERLAP = 1.0
out = Path("public/art")
tau = 2 * np.pi
sin = np.sin
exp = np.exp


def note(n):
    return 440 * 2 ** ((n - 69) / 12)


def axis(seconds):
    return np.arange(round(seconds * S)) / S


def shape(t, attack, decay, release=0.03):
    fade = np.clip((t[-1] - t) / release, 0, 1)
    return (1 - exp(-t / attack)) * exp(-t / decay) * fade


def hold(t, attack, release):
    return np.clip(t / attack, 0, 1) ** 0.8 * np.clip((t[-1] - t) / release, 0, 1)


class Song:
    def __init__(self, name, bpm, bars, seed):
        self.name = name
        self.beat = 60 / bpm
        self.bars = bars
        self.N = round(S * self.beat * 4 * bars)
        self.rng = np.random.default_rng(seed)
        self.tracks = {}

    def noise(self, t, lo, hi):
        n = len(t)
        f = np.fft.rfftfreq(n, 1 / S)
        band = 1 / (1 + (lo / np.maximum(f, 1)) ** 4) / (1 + (f / hi) ** 4)
        y = np.fft.irfft(np.fft.rfft(self.rng.standard_normal(n)) * band, n)
        return y / y.std()

    def put(self, track, beat, wave, gain, pan=0.0):
        dest = self.tracks.setdefault(track, np.zeros((2, self.N)))
        at = round(beat * self.beat * S)
        where = (at + np.arange(len(wave))) % self.N
        for side, p in ((0, pan), (1, -pan)):
            np.add.at(dest[side], where, wave * gain * np.sqrt((1 - p) / 2))

    def echo(self, track, steps, gain, cross=True):
        """Dotted repeats, swapping sides each time."""
        dry = self.tracks[track]
        wet = dry
        for k in range(1, 4):
            wet = np.roll(wet, round(steps * self.beat * S), axis=1)
            if cross:
                wet = wet[::-1]
            dry = dry + wet * gain**k
        self.tracks[track] = dry

    def room(self, track, seconds, amount, lo=180, hi=7200):
        """A hall from decaying noise, folded around the ring."""
        t = axis(min(seconds * 2.4, self.N / S))
        dry = self.tracks[track]
        wet = np.zeros_like(dry)
        for side in range(2):
            ir = self.noise(t, lo, hi) * exp(-t / (seconds / 2.3)) * (1 - exp(-t / 0.012))
            ir /= np.sqrt(np.sum(ir**2))
            size = np.zeros(self.N)
            size[: len(ir)] = ir
            wet[side] = np.fft.irfft(np.fft.rfft(dry[side]) * np.fft.rfft(size), self.N)
        self.tracks[track] = dry + amount * wet

    def pump(self, track, depth, decay=0.085, every=1.0, rest=()):
        """Duck a track under the kick."""
        t = np.arange(self.N) / S
        gain = 1 - depth * exp(-(t % (self.beat * every)) / decay)
        bar = (t / (self.beat * 4)).astype(int)
        gain[np.isin(bar, rest)] = 1
        self.tracks[track] = self.tracks[track] * gain

    def finish(self, drive, loudness=-11.6):
        mix = sum(self.tracks.values())
        mix = np.fft.irfft(
            np.fft.rfft(mix) * (1 / (1 + (28 / np.maximum(np.fft.rfftfreq(self.N, 1 / S), 1)) ** 4)),
            self.N,
        )
        mix = mix / np.sqrt(np.mean(mix**2)) * 0.17
        gain = drive
        # Two passes settle every theme at the loudness of the title track.
        for _ in range(4):
            song = np.tanh(mix * gain) * 0.9
            gain *= 10 ** ((loudness - measure(song)) / 20)
        song = np.tanh(mix * gain) * 0.9
        tail = song[:, : round(OVERLAP * S)]
        emit(self.name, np.concatenate((song, tail), axis=1))


def measure(song):
    run = subprocess.run(
        ["ffmpeg", "-hide_banner", "-f", "f32le", "-ac", "2", "-ar", str(S), "-i", "-"]
        + ["-af", "ebur128", "-f", "null", "-"],
        input=song.T.astype(np.float32).tobytes(),
        capture_output=True,
        check=True,
    )
    lines = run.stderr.decode().split("Summary:")[1].splitlines()
    return float(next(x for x in lines if "I:" in x).split()[1])


def emit(name, song):
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ac", "2", "-ar", str(S), "-i", "-"]
        + ["-c:a", "libmp3lame", "-b:a", "128k", "-map_metadata", "-1", "-bitexact"]
        + [str(out / (name + ".mp3"))],
        input=song.T.astype(np.float32).tobytes(),
        check=True,
    )
    seconds = song.shape[1] / S - OVERLAP
    print(name, f"loop {seconds:.3f} s", f"peak {np.abs(song).max():.2f}", f"{measure(song):.1f} LUFS")


# Instruments. Each returns one mono note.
def string(song, pitch, seconds, bright=0.5, damp=0.996):
    """A plucked string: a burst of noise that circles and dulls."""
    period = S / note(pitch)
    n = int(period)
    rows = int(seconds * S / n) + 2
    first = song.rng.uniform(-1, 1, n)
    for _ in range(int(1 + 5 * (1 - bright))):
        first = 0.5 * (first + np.roll(first, 1))
    # Plucking near the bridge hollows out the tone.
    first = first - 0.7 * np.roll(first, max(1, n // 6))
    table = np.empty((rows, n))
    table[0] = first / np.abs(first).max()
    for k in range(1, rows):
        table[k] = damp * (0.5 * table[k - 1] + 0.5 * np.roll(table[k - 1], 1))
    wave = table.ravel()
    # Each trip round the loop is half a sample long too; retune by resampling.
    t = axis(seconds)
    y = np.interp(t * note(pitch) * (n + 0.5) , np.arange(len(wave)), wave, right=0)
    return y * np.clip((t[-1] - t) / 0.08, 0, 1) * np.clip(t / 0.0012, 0, 1)


def saw(pitch, seconds, open_, close, detune=(0, 0.11, -0.12), attack=0.006, release=0.06, decay=9):
    """Detuned saws built from partials. The high ones fade first, like a filter."""
    t = axis(seconds)
    y = np.zeros_like(t)
    f0 = note(pitch)
    top = min(int(9000 / f0), 40)
    for d_i, d in enumerate(detune):
        f = f0 * 2 ** (d / 12)
        phase = tau * f * t + d_i * 1.9
        for k in range(1, top + 1):
            cut = close + (open_ - close) * exp(-t / 0.16)
            y += sin(k * phase) / k * 1 / (1 + (k * f / cut) ** 4)
    return y / len(detune) * hold(t, attack, release) * exp(-t / decay)


def pad(pitch, seconds, warm=1300, attack=0.35, release=0.6):
    t = axis(seconds)
    y = np.zeros_like(t)
    for d, p in ((0, 0), (0.07, 2.1), (-0.08, 4.4)):
        f = note(pitch + d)
        phase = tau * f * t + p + 0.03 * sin(t * 5.1 + p)
        for k in range(1, 9):
            y += sin(k * phase) / k**1.15 / (1 + (k * f / warm) ** 2)
    return y / 3 * hold(t, attack, release)


def strings(pitch, seconds, warm=2600):
    """A bowed section, slower to speak, with vibrato that arrives late."""
    t = axis(seconds)
    y = np.zeros_like(t)
    late = np.clip((t - 0.25) / 0.5, 0, 1)
    for d, p, v in ((0.05, 0, 5.3), (-0.06, 1.3, 5.9), (0.12, 3.9, 4.8), (-0.13, 2.2, 5.6)):
        f = note(pitch + d)
        phase = tau * f * t + p + 0.055 * late * sin(tau * v * t + p) * f / 90
        for k in range(1, 13):
            y += sin(k * phase) / k * (1 if k % 2 else 0.8) / (1 + (k * f / warm) ** 3)
    return y / 4 * hold(t, 0.14, 0.25)


def flute(song, pitch, seconds, slide=0.0):
    """Breathy bamboo: a soft tone that bends up into pitch."""
    t = axis(seconds)
    f = note(pitch)
    bend = -slide * exp(-t / 0.07)
    late = np.clip((t - 0.22) / 0.4, 0, 1)
    wobble = 0.16 * late * sin(tau * 5.1 * t)
    phase = tau * np.cumsum(f * 2 ** ((bend + wobble) / 12)) / S
    tone = sin(phase) + 0.28 * sin(2 * phase + 0.4) + 0.1 * sin(3 * phase)
    air = song.noise(t, f * 0.9, f * 3.2)
    return (tone * (1 + 0.12 * late * sin(tau * 5.1 * t)) + air * (0.07 + 0.3 * exp(-t / 0.05))) * hold(
        t, 0.045, 0.12
    )


def bell(pitch, seconds):
    t = axis(seconds)
    f = note(pitch)
    y = np.zeros_like(t)
    for ratio, level, decay in ((1, 1, 1.1), (2.0, 0.5, 0.8), (2.76, 0.32, 0.42), (5.4, 0.16, 0.19)):
        y += level * sin(tau * f * ratio * t) * exp(-t / decay)
    return y * np.clip(t / 0.002, 0, 1) * np.clip((t[-1] - t) / 0.1, 0, 1)


def bar(pitch, seconds=0.9):
    """A wooden marimba bar."""
    t = axis(seconds)
    f = note(pitch)
    body = sin(tau * f * t) * exp(-t / (0.5 * (220 / f) ** 0.5))
    edge = 0.3 * sin(tau * f * 3.93 * t) * exp(-t / 0.06) + 0.14 * sin(tau * f * 9.5 * t) * exp(-t / 0.018)
    return (body + edge) * np.clip(t / 0.0015, 0, 1) * np.clip((t[-1] - t) / 0.08, 0, 1)


def bass(pitch, seconds, drive=1.4, buzz=0.32):
    t = axis(seconds)
    phase = tau * (note(pitch) * t + 0.7 * (1 - exp(-t * 76)))
    y = sin(phase) + 0.25 * sin(2 * phase) + buzz * sin(3 * phase + 0.44 * sin(2 * phase))
    return np.tanh(y * drive) * shape(t, 0.006, 0.75, 0.04)


def kick(song, low=47, punch=3.6, length=0.14):
    t = axis(0.55)
    y = sin(tau * (low * t + punch * (1 - exp(-t * 37)) + 2.1 * (1 - exp(-t * 134))))
    return np.tanh(y * shape(t, 0.0009, length) * 1.9) + 0.09 * song.noise(t, 2500, 8800) * exp(-t / 0.005)


def snare(song, tone=185, body=0.08, rattle=0.09):
    t = axis(0.5)
    y = 0.7 * sin(tau * (tone * t + 0.47 * (1 - exp(-t * 93)))) * shape(t, 0.0012, body)
    return y + 0.5 * song.noise(t, 900, 11500) * shape(t, 0.0005, rattle)


def clap(song):
    t = axis(0.42)
    burst = sum(exp(-np.clip(t - d, 0, None) / 0.008) * (t >= d) for d in (0, 0.011, 0.023))
    return song.noise(t, 850, 6200) * (0.55 * burst + (t >= 0.03) * exp(-t / 0.085) * 0.8) * 0.5


def hat(song, length=0.03):
    t = axis(max(0.12, length * 6))
    return song.noise(t, 7400, 16000) * shape(t, 0.0006, length) * 0.3


def taiko(song, pitch=62, length=0.34):
    t = axis(1.3)
    y = sin(tau * (pitch * t + 1.7 * (1 - exp(-t * 26)))) * shape(t, 0.0015, length)
    y += 0.34 * sin(tau * (pitch * 1.59 * t + 0.9 * (1 - exp(-t * 40)))) * shape(t, 0.0015, length * 0.5)
    skin = song.noise(t, 160, 1500) * shape(t, 0.0009, 0.026) * 0.55
    return np.tanh((y + skin) * 1.5)


def rim(song):
    t = axis(0.2)
    return (sin(tau * 830 * t) + 0.7 * sin(tau * 1290 * t) + song.noise(t, 1800, 7000) * 0.4) * shape(t, 0.0005, 0.019)


def riser(song, seconds, lo=900, hi=12000):
    t = axis(seconds)
    return song.noise(t, lo, hi) * (t / t[-1]) ** 2.4 * np.clip((t[-1] - t) / 0.02, 0, 1)


def line(song, track, start, notes, play, gain, pan=0.0):
    """notes: (beat, pitch, beats long[, accent])"""
    for n in notes:
        b, p, d = n[:3]
        song.put(track, start + b, play(p, d * song.beat), gain * (n[3] if len(n) > 3 else 1), pan)


def shrine():
    """Moon Gate. Koto, bamboo flute and big drums over a slow, heavy beat."""
    s = Song("shrine", 92, 20, 311)
    # D hirajoshi: D E F A Bb.
    roots = [38, 38, 34, 33]
    beds = [(50, 57, 62, 65), (50, 57, 64, 65), (46, 53, 62, 65), (45, 52, 57, 64)]
    runs = [
        (74, 69, 65, 69, 76, 69, 65, 64),
        (74, 70, 69, 65, 64, 65, 69, 62),
        (77, 74, 70, 65, 74, 70, 65, 62),
        (76, 69, 64, 69, 74, 69, 64, 57),
    ]
    boom, rattle, tick = kick(s, 45, 3.9, 0.19), snare(s, 172, 0.1, 0.12), hat(s, 0.022)
    deep, high, wood = taiko(s), taiko(s, 92, 0.2), rim(s)
    for b in range(s.bars):
        k, at = b % 4, b * 4
        calm = b in (12, 13, 14, 15)
        for i, p in enumerate(beds[k]):
            s.put("bed", at, pad(p, s.beat * 4.5, 900), 0.075, (i - 1.5) * 0.4)
        for i, p in enumerate(runs[k]):
            if calm and i % 2:
                continue
            accent = (1.0, 0.55, 0.75, 0.6, 0.9, 0.55, 0.75, 0.6)[i]
            s.put("koto", at + i / 2, string(s, p, 1.5, 0.6), 0.4 * accent, -0.3 + 0.08 * i)
        if b % 4 == 3:
            for i, p in enumerate((62, 64, 65, 69, 70, 74)):
                s.put("koto", at + 3 + i / 8, string(s, p, 1.1, 0.7), 0.2 + i * 0.016, 0.3)
        # Drums. Half time, so the backbeat lands once a bar.
        if not calm:
            for beat, v in ((0, 1), (1.5, 0.62), (2.75, 0.74)) if b % 2 else ((0, 1), (2.5, 0.72)):
                s.put("drums", at + beat, boom, 0.42 * v)
            s.put("drums", at + 2, rattle, 0.3, 0.05)
            for i in range(8):
                s.put("drums", at + i / 2, tick, 0.24 if i % 2 else 0.14, 0.3)
            if b >= 4:
                for i in (5, 11, 13):
                    s.put("drums", at + i / 4, wood, 0.06, -0.45)
        for beat, v in ((0, 1), (0.75, 0.45), (1.5, 0.6)):
            s.put("taiko", at + beat, deep, (0.27 if not calm else 0.34) * v, -0.12)
        if b % 2 or calm:
            for i, v in enumerate((0.5, 0.35, 0.65, 0.45)):
                s.put("taiko", at + 3 + i / 4, high, 0.2 * v, 0.34)
        if b in (3, 11, 15, 19):
            for i in range(8):
                s.put("taiko", at + 2 + i / 4, deep if i % 2 else high, 0.1 + 0.025 * i, 0.3 * (-1) ** i)
        root = roots[k]
        steps = ((0, 1.4, 1), (1.5, 0.9, 0.7), (2.75, 1.1, 0.8)) if not calm else ((0, 3.6, 0.9),)
        for beat, d, v in steps:
            s.put("bass", at + beat, bass(root, d * s.beat, 1.25, 0.24), 0.26 * v)
    breath = lambda p, d: flute(s, p, d, 1.0)
    call = [(0, 69, 1.5), (1.5, 70, 0.5), (2, 69, 1), (3, 65, 1), (4, 64, 2.6), (7, 62, 1)]
    answer = [(0, 65, 1.5), (1.5, 69, 0.5), (2, 70, 1.4), (3.5, 74, 0.5), (4, 69, 3.2)]
    climb = [(0, 74, 1.5), (1.5, 76, 0.5), (2, 77, 1), (3, 76, 1), (4, 74, 1.5), (5.5, 70, 0.5), (6, 69, 1.8)]
    close = [(0, 70, 1.5), (1.5, 69, 0.5), (2, 65, 1), (3, 64, 1), (4, 69, 1.4), (5.5, 64, 0.5), (6, 62, 1.9)]
    for start, phrase, v in (
        (16, call, 1), (24, answer, 1), (32, climb, 1), (40, close, 1),
        (48, call, 0.8), (56, answer, 0.8), (64, climb, 1), (72, close, 1),
    ):
        line(s, "flute", start, phrase, breath, 0.115 * v, 0.12)
    s.put("drums", 15 * 4 + 1, riser(s, s.beat * 3), 0.05)
    s.echo("koto", 0.75, 0.34)
    s.echo("flute", 1.5, 0.28)
    s.room("koto", 2.2, 0.3)
    s.room("flute", 3.2, 0.5)
    s.room("taiko", 2.4, 0.34, 60, 2600)
    s.room("bed", 3, 0.5)
    s.pump("bed", 0.4, 0.12, 2, (12, 13, 14, 15))
    s.finish(1.5)


def neon():
    """Koi Express. A night train: a rolling bass, gated snares and a bright lead."""
    s = Song("neon", 140, 28, 912)
    # E minor: Em C G D, then Am C B B for the turn.
    plan = [(40, (59, 64, 67, 71)), (36, (60, 64, 67, 72)), (43, (59, 62, 67, 71)), (38, (57, 62, 66, 69))]
    turn = [(45, (60, 64, 69, 72)), (36, (60, 64, 67, 72)), (35, (59, 63, 66, 71)), (35, (57, 63, 66, 69))]
    boom, crack, tick, wash = kick(s, 49, 3.5, 0.12), snare(s, 190, 0.09, 0.16), hat(s, 0.02), hat(s, 0.09)
    hook = [
        (0, 76, 0.5), (0.75, 79, 0.5), (1.5, 78, 0.5), (2, 76, 0.75), (3, 74, 0.5), (3.5, 71, 0.5),
        (4, 72, 1.25), (5.5, 76, 0.5), (6, 79, 1), (7, 78, 0.5), (7.5, 76, 0.5),
        (8, 74, 1.25), (9.5, 71, 0.5), (10, 74, 1), (11, 79, 1),
        (12, 78, 1.5), (13.5, 74, 0.5), (14, 69, 1.5),
    ]
    lift = [
        (0, 84, 1, 0.9), (1, 81, 0.5), (1.5, 76, 0.5), (2, 81, 1.5), (3.5, 83, 0.5),
        (4, 84, 1.25, 0.9), (5.5, 83, 0.5), (6, 79, 1.5), (7.5, 76, 0.5),
        (8, 78, 1.5), (9.5, 75, 0.5), (10, 78, 1), (11, 83, 1),
        (12, 81, 1), (13, 78, 1), (14, 75, 1), (15, 71, 0.9),
    ]
    for b in range(s.bars):
        part = b // 4
        calm = part == 4
        root, chord = (turn if part in (3, 6) else plan)[b % 4]
        at = b * 4
        for i, p in enumerate(chord):
            s.put("pads", at, pad(p, s.beat * 4.3, 1500 if not calm else 800, 0.08), 0.06, (i - 1.5) * 0.5)
        for i in range(16):
            if calm and i % 4:
                continue
            up = 12 if i % 8 in (3, 6) else 0
            accent = 0.7 if i % 4 == 0 else 1
            s.put("bass", at + i / 4, saw(root + up, s.beat * 0.24, 1500, 240, (0, 0.09), 0.003, 0.02), 0.21 * accent)
            s.put("sub", at + i / 4, bass(root - 12 if root > 35 else root, s.beat * 0.24, 1.1, 0.05), 0.11)
        for i in range(16):
            p = chord[(i * 3) % 4] + (12 if i % 6 == 0 else 0)
            quiet = 0.5 + 0.5 * sin(tau * (b * 16 + i) / 128) ** 2
            s.put("arp", at + i / 4, saw(p + 12, 0.16, 3600, 700, (0, 0.07), 0.002, 0.05, 0.14), 0.115 * quiet, 0.6 * (-1) ** i)
        if not calm:
            for j in range(4):
                if not (b % 8 == 7 and j == 3):
                    s.put("drums", at + j, boom, 0.47)
                s.put("drums", at + j + 0.5, wash, 0.2, 0.25)
            for j in (1, 3):
                s.put("gate", at + j, crack, 0.3)
            for i in range(16):
                s.put("drums", at + i / 4, tick, 0.13 if i % 2 else 0.08, -0.3)
        elif b % 4 == 3:
            for i in range(12):
                s.put("gate", at + 1 + i / 4, crack, 0.05 + 0.016 * i, 0.2 * (-1) ** i)
        if b % 8 == 7:
            for i, v in enumerate((0.5, 0.7, 0.9, 1)):
                s.put("gate", at + 3 + i / 4, crack, 0.2 * v, 0.3 * (-1) ** i)
            s.put("drums", at + 2, riser(s, s.beat * 2), 0.05)
    voice = lambda p, d: saw(p, d + 0.05, 5200, 1900, (0, 0.08, -0.09), 0.006, 0.06, 1.4)
    for part, phrase, v in ((1, hook, 1), (2, hook, 1), (3, lift, 1), (4, hook, 0.55), (5, hook, 1), (6, lift, 1)):
        line(s, "lead", part * 16, phrase, voice, 0.15 * v, 0.06)
        if part in (2, 5):
            line(s, "lead", part * 16, [(b, p - 12, d) for b, p, d in hook], voice, 0.07, -0.3)
    s.echo("lead", 0.75, 0.32)
    s.echo("arp", 0.75, 0.3)
    s.room("lead", 1.8, 0.28)
    s.room("gate", 0.5, 0.5, 300, 8000)
    s.room("pads", 2.2, 0.4)
    rest = tuple(range(16, 20))
    s.pump("pads", 0.72, 0.1, 1, rest)
    s.pump("bass", 0.55, 0.06, 1, rest)
    s.pump("sub", 0.6, 0.06, 1, rest)
    s.pump("arp", 0.4, 0.08, 1, rest)
    s.finish(1.5)


def summit():
    """Cloudbreak. Strings and bells over great drums, in B minor."""
    s = Song("summit", 112, 24, 77)
    plan = [(35, (54, 59, 62, 66)), (31, (55, 59, 62, 67)), (38, (54, 57, 62, 66)), (33, (52, 57, 61, 64))]
    turn = [(28, (52, 55, 59, 64)), (31, (55, 59, 62, 67)), (33, (57, 61, 64, 69)), (30, (54, 58, 61, 66))]
    deep, mid, high = taiko(s, 52, 0.42), taiko(s, 78, 0.26), taiko(s, 112, 0.17)
    boom, crack, tick = kick(s, 44, 4, 0.2), snare(s, 168, 0.11, 0.17), hat(s, 0.02)
    theme = [
        (0, 66, 1.5), (1.5, 71, 0.5), (2, 73, 1), (3, 74, 1), (4, 71, 2.5), (6.5, 69, 0.5), (7, 67, 1),
        (8, 69, 1.5), (9.5, 74, 0.5), (10, 78, 1.5), (11.5, 76, 0.5), (12, 73, 2), (14, 69, 1), (15, 73, 1),
    ]
    rise = [
        (0, 76, 1.5), (1.5, 74, 0.5), (2, 71, 1), (3, 76, 1), (4, 79, 2), (6, 78, 1), (7, 74, 1),
        (8, 76, 1.5), (9.5, 78, 0.5), (10, 81, 2), (12, 78, 1.5), (13.5, 76, 0.5), (14, 73, 1), (15, 70, 1),
    ]
    for b in range(s.bars):
        part, at = b // 4, b * 4
        calm = part == 3
        root, chord = (turn if part in (2, 5) else plan)[b % 4]
        for i, p in enumerate(chord):
            s.put("bed", at, strings(p, s.beat * 4.15, 1500), 0.075, (i - 1.5) * 0.45)
            s.put("bed", at, pad(p - 12 if i else p, s.beat * 4.4, 700), 0.05, (1.5 - i) * 0.4)
        # A spiccato ostinato keeps the pulse moving under the long notes.
        if not calm:
            for i in range(8):
                p = chord[(0, 2, 1, 3, 2, 1, 3, 2)[i]] + 12
                s.put("spic", at + i / 2, strings(p, s.beat * 0.34, 3400), 0.2 if i % 4 else 0.3, -0.35)
                s.put("spic", at + i / 2 + 0.25, strings(chord[i % 4], s.beat * 0.24, 2600), 0.13, 0.35)
        for i in range(4 if not calm else 8):
            p = chord[(i * 2 + (b % 2)) % 4] + 24
            s.put("bells", at + i * (1 if not calm else 0.5), bell(p, 1.9), 0.05 if not calm else 0.08, 0.5 * (-1) ** i)
        if not calm:
            s.put("drums", at, boom, 0.42)
            s.put("drums", at + 2, crack, 0.3)
            s.put("drums", at + (2.5 if b % 2 else 1.5), boom, 0.28)
            for i in range(8):
                s.put("drums", at + i / 2, tick, 0.2 if i % 2 else 0.12, 0.3)
            for beat, d, v, p in ((0, deep, 1, 0), (0.75, mid, 0.5, 0.3), (1.5, mid, 0.62, 0.3), (2, deep, 0.7, 0), (3, mid, 0.6, -0.3), (3.5, high, 0.7, -0.4)):
                s.put("taiko", at + beat, d, 0.27 * v, p)
        else:
            s.put("taiko", at, deep, 0.22)
        if b % 4 == 3:
            for i in range(8):
                s.put("taiko", at + 2 + i / 4, (mid, high)[i % 2], (0.07 + 0.02 * i) * (1.2 if calm else 1), 0.35 * (-1) ** i)
        for beat, d in ((0, 1.9), (2, 0.9), (3, 0.9)) if not calm else ((0, 3.8),):
            s.put("bass", at + beat, bass(root, d * s.beat, 1.2, 0.2), 0.23)
    bowed = lambda p, d: strings(p, d + 0.12, 3600)
    for part, phrase, v in ((1, theme, 1), (2, rise, 1), (3, theme, 0.6), (4, theme, 1), (5, rise, 1)):
        line(s, "lead", part * 16, phrase, bowed, 0.17 * v, 0.1)
        if part in (2, 4, 5):
            line(s, "lead", part * 16, [(n[0], n[1] - 12, n[2]) for n in phrase], bowed, 0.1, -0.2)
    s.put("drums", 15 * 4 + 1, riser(s, s.beat * 3, 500, 9000), 0.06)
    s.put("drums", 23 * 4 + 2, riser(s, s.beat * 2, 500, 9000), 0.045)
    s.echo("bells", 0.75, 0.36)
    s.room("bells", 3.4, 0.5)
    s.room("lead", 2.6, 0.42)
    s.room("spic", 1.6, 0.3)
    s.room("taiko", 2.8, 0.4, 50, 2400)
    s.room("bed", 3, 0.4)
    s.pump("bed", 0.3, 0.13, 2, (12, 13, 14, 15))
    s.finish(1.5)


def tide():
    """Solstice Bay. Marimba, claps and a loose bass at sunset."""
    s = Song("tide", 116, 24, 505)
    plan = [(38, (54, 57, 62, 69)), (33, (52, 57, 61, 64)), (40, (56, 59, 64, 71)), (30, (54, 57, 61, 66))]
    boom, slap, tick, shake = kick(s, 48, 3.4, 0.13), clap(s), hat(s, 0.018), hat(s, 0.045)
    conga, tok = taiko(s, 196, 0.09), rim(s)
    riffs = [
        ((0, 69), (0.75, 74), (1.5, 78), (2, 76), (2.75, 74), (3.5, 69)),
        ((0, 69), (0.75, 73), (1.5, 76), (2, 73), (2.75, 69), (3.5, 64)),
        ((0, 71), (0.75, 76), (1.5, 80), (2, 78), (2.75, 76), (3.5, 71)),
        ((0, 69), (0.75, 73), (1.5, 78), (2, 76), (2.75, 73), (3.5, 69)),
    ]
    tune = [
        (0, 78, 1), (1, 76, 0.5), (1.5, 74, 1), (2.5, 76, 0.5), (3, 78, 1), (4, 76, 1.5), (5.5, 73, 0.5), (6, 69, 1.5),
        (8, 76, 1), (9, 78, 0.5), (9.5, 80, 1), (10.5, 78, 0.5), (11, 76, 1), (12, 78, 1.5), (13.5, 81, 0.5), (14, 73, 1.5),
    ]
    for b in range(s.bars):
        part, at = b // 4, b * 4
        calm = part == 3
        root, chord = plan[b % 4]
        for i, p in enumerate(chord):
            s.put("bed", at, pad(p, s.beat * 4.4, 1100, 0.12), 0.075, (i - 1.5) * 0.45)
            if not calm:
                for beat in (0.5, 1.5, 2.25, 3.5):
                    s.put("keys", at + beat, string(s, p, 0.5, 0.35, 0.985), 0.17, (i - 1.5) * 0.3)
        for beat, p in riffs[b % 4]:
            s.put("wood", at + beat, bar(p), 0.18, 0.22)
            if part in (2, 5):
                s.put("wood", at + beat, bar(p - 12), 0.13, -0.3)
        if not calm:
            for j in range(4):
                if not (b % 8 == 7 and j == 3):
                    s.put("drums", at + j, boom, 0.44)
                s.put("drums", at + j + 0.5, shake, 0.19, 0.3)
            for j in (1, 3):
                s.put("drums", at + j, slap, 0.3)
            for i in range(16):
                s.put("drums", at + i / 4 + (0.04 if i % 2 else 0), tick, 0.2 if i % 2 else 0.1, -0.35)
            for beat, v in ((0.75, 0.7), (1.5, 1), (2.75, 0.8), (3.25, 0.6), (3.5, 0.9)):
                s.put("conga", at + beat, conga, 0.13 * v, -0.4)
            for beat, d, v in ((0.5, 0.45, 1), (1.5, 0.45, 0.9), (2.25, 0.3, 0.7), (2.75, 0.6, 0.9), (3.5, 0.45, 0.8)):
                s.put("bass", at + beat, bass(root, d * s.beat, 1.15, 0.16), 0.25 * v)
        else:
            s.put("bass", at, bass(root, 3.7 * s.beat, 1.1, 0.12), 0.2)
            for i in range(4):
                s.put("conga", at + i, tok, 0.07, 0.4)
        if b % 8 == 7:
            for i in range(6):
                s.put("conga", at + 2.5 + i / 4, conga, 0.07 + 0.02 * i, 0.4 * (-1) ** i)
            s.put("drums", at + 2, riser(s, s.beat * 2), 0.045)

    def steel(p, d):
        ring, air = bell(p, d + 0.5) * 0.55, flute(s, p, d + 0.1, 0.35) * 0.5
        ring[: len(air)] += air
        return ring

    for part, v in ((1, 0.9), (2, 1), (3, 0.7), (4, 0.9), (5, 1)):
        line(s, "lead", part * 16, tune, steel, 0.15 * v, 0.1)
    s.echo("lead", 0.75, 0.3)
    s.echo("wood", 0.75, 0.26)
    s.room("lead", 2.2, 0.34)
    s.room("wood", 1.5, 0.24)
    s.room("keys", 1.4, 0.24)
    s.room("bed", 2.6, 0.4)
    s.pump("bed", 0.62, 0.11, 1, (12, 13, 14, 15))
    s.pump("keys", 0.3, 0.08, 1)
    s.finish(1.5)


def evenfall():
    """The last fight, in F sharp minor. She keeps every place the ladder went
    through, so each of their melodies comes back for a bar in the quiet part."""
    s = Song("evenfall", 132, 32, 1913)
    plan = [(42, (54, 57, 61, 66)), (38, (54, 57, 62, 66)), (33, (52, 57, 61, 64)), (40, (52, 56, 59, 64))]
    answer = [(42, (54, 57, 61, 66)), (38, (54, 57, 62, 66)), (35, (54, 59, 62, 66)), (37, (53, 56, 61, 65))]
    rise = [(35, (54, 59, 62, 66)), (37, (53, 56, 61, 65)), (38, (54, 57, 62, 66)), (40, (56, 59, 64, 68))]
    still = [(42, (54, 57, 61, 66)), (42, (54, 57, 61, 64)), (38, (54, 57, 62, 66)), (35, (54, 59, 62, 66))]
    parts = [plan, plan, answer, rise, still, rise, plan, answer]
    deep, mid, high = taiko(s, 49, 0.46), taiko(s, 76, 0.26), taiko(s, 108, 0.17)
    boom, crack, palm = kick(s, 46, 4, 0.16), snare(s, 176, 0.11, 0.17), clap(s)
    tick, wash = hat(s, 0.02), hat(s, 0.1)
    star = [
        (0, 66, 1), (1, 73, 2), (3, 71, 0.5), (3.5, 69, 0.5), (4, 74, 1.5), (5.5, 73, 0.5), (6, 69, 2),
        (8, 73, 1), (9, 76, 2), (11, 74, 0.5), (11.5, 73, 0.5), (12, 71, 1.5), (13.5, 73, 0.5), (14, 68, 2),
    ]
    dusk = star[:7] + [(8, 71, 1), (9, 74, 2), (11, 78, 1), (12, 77, 2), (14, 80, 1), (15, 77, 1)]
    climb = [
        (0, 74, 1.5), (1.5, 73, 0.5), (2, 71, 1), (3, 74, 1), (4, 73, 2), (6, 77, 1), (7, 80, 1),
        (8, 78, 1.5), (9.5, 76, 0.5), (10, 74, 1), (11, 78, 1), (12, 80, 2), (14, 83, 2),
    ]
    for b in range(s.bars):
        part, at = b // 4, b * 4
        calm, first = part == 4, part == 0
        root, chord = parts[part][b % 4]
        for i, p in enumerate(chord):
            s.put("bed", at, strings(p, s.beat * 4.15, 1100 if calm else 1700), 0.07, (i - 1.5) * 0.45)
            s.put("bed", at, pad(p + 12, s.beat * 4.4, 800 if calm else 1200), 0.034, (1.5 - i) * 0.5)
        # Star trails: one thin line of sixteenths that never stops turning.
        for i in range(16):
            p = chord[(0, 2, 3, 1, 2, 3, 0, 2)[i % 8]] + (24 if i % 8 in (2, 5) else 12)
            soft = 0.45 if calm or first else 1
            s.put("arp", at + i / 4, saw(p, s.beat * 0.22, 3000 if i % 4 else 4200, 700, (0, 0.08), 0.003, 0.03), 0.075 * soft, 0.45 * (-1) ** i)
        if not calm:
            for i in range(8):
                up = 12 if i in (3, 6) else 0
                s.put("bass", at + i / 2, bass(root + up, s.beat * 0.44, 1.5, 0.3), 0.17 if first else 0.24)
            for i in range(0, 8):
                p = chord[(0, 2, 1, 3, 2, 1, 3, 2)[i]]
                if not first:
                    s.put("spic", at + i / 2, strings(p + 12, s.beat * 0.32, 3400), 0.17 if i % 4 else 0.26, -0.35)
                    s.put("spic", at + i / 2 + 0.25, strings(p, s.beat * 0.22, 2600), 0.11, 0.35)
        else:
            s.put("bass", at, bass(root, s.beat * 3.7, 1.1, 0.1), 0.2)
        if first:
            s.put("taiko", at, deep, 0.25)
            s.put("taiko", at + 2.5, mid, 0.13, 0.3)
            for i in range(8):
                s.put("drums", at + i / 2, tick, 0.12 if i % 2 else 0.07, 0.3)
        elif calm:
            s.put("taiko", at, deep, 0.2)
        else:
            for beat in (0, 1.5, 2.5) if b % 2 else (0, 0.75, 2.5):
                s.put("drums", at + beat, boom, 0.44 if beat == 0 else 0.32)
            for beat in (1, 3):
                s.put("drums", at + beat, crack, 0.32)
                s.put("drums", at + beat, palm, 0.12, 0.1)
            for i in range(8):
                s.put("drums", at + i / 2, wash if i % 4 == 2 else tick, 0.17 if i % 2 else 0.12, 0.3)
            for beat, d, v, p in ((0, deep, 1, 0), (0.75, mid, 0.5, 0.35), (1.75, mid, 0.6, 0.35), (2, deep, 0.6, 0), (3, mid, 0.6, -0.35), (3.5, high, 0.7, -0.45)):
                s.put("taiko", at + beat, d, 0.22 * v, p)
        if b % 4 == 3 and part != 4:
            for i in range(8):
                s.put("taiko", at + 2 + i / 4, high if i > 4 else mid, 0.06 + 0.02 * i, 0.5 * (-1) ** i)
        if b % 8 == 7 or b == 19:
            s.put("drums", at, riser(s, s.beat * 4), 0.05)

    def voice(p, d):
        # Bowed strings with a saw inside them, like a held breath of light.
        return 0.72 * strings(p, d + 0.12, 3800) + 0.42 * saw(p, d + 0.12, 4200, 1900, (0, 0.09, -0.1), 0.02, 0.1, 6)

    def chime(p, d):
        return bell(p, d + 1.3)

    line(s, "bells", 0, [(b * 1.0, p + 12, d) for b, p, d in star], chime, 0.1, 0.2)
    for part, phrase, v in ((1, star, 1), (2, dusk, 1), (3, climb, 1), (5, climb, 1), (6, star, 1), (7, dusk, 1)):
        line(s, "lead", part * 16, phrase, voice, 0.2 * v, 0.05)
        if part > 4:
            line(s, "lead", part * 16, [(b, p - 12, d) for b, p, d in phrase], voice, 0.1, -0.35)
        if part in (2, 6, 7):
            line(s, "bells", part * 16, [(b, p + 12, d) for b, p, d in phrase if d >= 1], chime, 0.05, 0.4)
    # Moon Gate, Koi Express, Solstice Bay and Cloudbreak, each in its own voice.
    koto = [(i / 2, p + 4, 0.9) for i, p in enumerate((74, 69, 65, 69, 76, 69, 65, 64))]
    train = [(0, 78, 0.5), (0.75, 81, 0.5), (1.5, 80, 0.5), (2, 78, 0.75), (3, 76, 0.5), (3.5, 73, 0.5)]
    shore = [(0, 78, 1), (1, 76, 0.5), (1.5, 74, 1), (2.5, 76, 0.5), (3, 78, 1)]
    peak = [(0, 66, 1.5), (1.5, 71, 0.5), (2, 73, 1), (3, 74, 1)]
    line(s, "quote", 64, koto, lambda p, d: string(s, p, d + 0.9, 0.7), 0.3, -0.3)
    line(s, "quote", 68, train, lambda p, d: saw(p, d, 3600, 900, (0, 0.1, -0.1), 0.006, 0.08), 0.15, 0.3)
    line(s, "quote", 72, shore, lambda p, d: bar(p, d + 0.7), 0.3, -0.2)
    line(s, "quote", 72, shore, lambda p, d: flute(s, p, d, 0.3), 0.06, 0.2)
    line(s, "quote", 76, peak, lambda p, d: strings(p + 12, d + 0.1, 3000), 0.2, 0.1)
    s.echo("arp", 0.75, 0.3)
    s.echo("bells", 0.75, 0.3)
    s.echo("lead", 0.75, 0.2)
    s.echo("quote", 0.75, 0.34)
    s.room("lead", 2.2, 0.3)
    s.room("bells", 3.2, 0.5)
    s.room("quote", 3, 0.45)
    s.room("taiko", 2, 0.28)
    s.room("spic", 1.5, 0.22)
    s.room("bed", 2.8, 0.34)
    rest = tuple(range(0, 4)) + tuple(range(16, 20))
    s.pump("bed", 0.5, 0.11, 1, rest)
    s.pump("arp", 0.34, 0.08, 1, rest)
    s.pump("bass", 0.35, 0.05, 1, rest)
    s.finish(1.5)


if __name__ == "__main__":
    songs = {"shrine": shrine, "neon": neon, "summit": summit, "tide": tide, "evenfall": evenfall}
    for theme in sys.argv[1:] or songs:
        songs[theme]()
