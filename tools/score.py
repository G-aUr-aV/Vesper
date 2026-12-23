"""Compose 'After Midnight' and the short match stings from oscillators and filtered noise."""

import numpy as np
from scipy.signal import butter, sosfilt
import av
from pathlib import Path

S = 44100
out = Path("public/art")
pi = np.pi
tau = 2 * pi
sin = np.sin
exp = np.exp
rng = np.random.default_rng(5242)


def axis(seconds):
    return np.arange(round(seconds * S)) / S


def noise(t, lo, hi):
    band = butter(2, [lo, hi], btype="bandpass", fs=S, output="sos")
    n = sosfilt(band, rng.standard_normal(len(t)))
    return n / n.std()


def env(t, a, d):
    return (1 - exp(-t / a)) * exp(-t / d)


def note(n):
    return 440 * 2 ** ((n - 69) / 12)


def emit(name, wave, rate=128000):
    path = str(out / (name + ".mp3"))
    a = av.open(path, "w", format="mp3")
    stream = a.add_stream("libmp3lame", rate=S)
    stream.cctx.bit_rate = rate
    data = wave if wave.ndim > 1 else np.stack((wave, wave))
    for i in range(0, data.shape[1], 1152):
        buf = np.ascontiguousarray(data[:, i : i + 1152], np.float32)
        frame = av.AudioFrame.from_ndarray(buf, format="fltp", layout="stereo")
        frame.sample_rate = S
        frame.pts = i
        for packet in stream.encode(frame):
            a.mux(packet)
    for packet in stream.encode():
        a.mux(packet)
    a.close()
    print(name, round(data.shape[1] / S, 2), round(np.max(np.abs(data)), 3))


# A 24-bar club track. Render through two extra bars so that the reverb tail
# and the dotted echoes fold back into the first downbeat.
bpm = 128
beat = 60 / bpm
bars = 24
duration = beat * 4 * bars
N = round(S * duration)
music = np.zeros((2, N))
drums = music.copy()


def send(dest, bt, data, vol, pan=0):
    i = round(bt * beat * S) % N
    amt = min(len(data), N - i)
    for ch, p in [(0, pan), (1, -pan)]:
        gain = vol * np.sqrt(1 - p)
        dest[ch, i : i + amt] += data[:amt] * gain
        if amt < len(data):
            dest[ch, : len(data) - amt] += data[amt:] * gain


def pad(n, offset):
    f = note(n)
    t = axis(beat * 4.77)
    y = np.zeros_like(t)
    for d, v in [
        (1.0, 0.45),
        (1.004 + offset * 0.002, 0.32),
        (0.994 + offset * 0.002, 0.24),
    ]:
        phi = tau * f * d * t + offset + 0.029 * sin(t * 10)
        y += v * (
            sin(phi) + 0.32 * sin(2 * phi) + 0.16 * sin(4 * phi) + 0.13 * sin(phi * 5)
        )
    return y * env(t, 0.135, 3.4) * np.clip((t[-1] - t) / 0.42, 0, 1)


def lead(n, hold):
    f = note(n)
    t = axis(0.36 + hold * beat)
    phi = tau * f * t + 0.068 * sin(t * 27) + 0.04 * sin(t * 9.2)
    ring = (
        sin(phi + 2.23 * sin(phi * 2) * exp(-t / 0.083))
        + 0.19 * sin(2.007 * phi)
        + 0.18 * sin(0.992 * phi)
        + 0.08 * sin(phi * 3)
    )
    return env(t, 0.004, 0.152 + 0.28 * hold) * np.clip((t[-1] - t) / 0.24, 0, 1) * ring


def sub(n, l):
    f = note(n)
    t = axis(l * beat)
    phase = tau * (f * t + 0.72 * (1 - exp(-t * 76)))
    tone = (
        sin(phase)
        + 0.246 * sin(phase * 2)
        + 0.326 * sin(3 * phase + 0.44 * sin(phase * 2))
    )
    return (
        np.tanh(tone * 1.42) * env(t, 0.009, 0.6) * np.clip((t[-1] - t) / 0.042, 0, 1)
    )


t = axis(0.55)
kick = sin(tau * (48 * t + 3.6 * (1 - exp(-t * 37)) + 2.1 * (1 - exp(-t * 134)))) * env(
    t, 0.00085, 0.138
)
kick = np.tanh(kick * 1.85) + noise(t, 2500, 8800) * env(t, 0.00029, 0.005) * 0.103
snare = (
    sin(tau * (183 * t + 0.47 * (1 - exp(-t * 93)))) + 0.36 * sin(tau * 343 * t)
) * env(t, 0.0015, 0.076)
snare = (
    snare * 0.74
    + noise(t, 900, 11900) * env(t, 0.00038, 0.088) * 0.526
    + noise(t, 2200, 5600) * env(t, 0.00049, 0.033) * 0.43
)
hat = noise(t, 7540, 16600) * env(t, 0.0005, 0.028) * 0.28
openhat = noise(t, 6690, 15520) * env(t, 0.003, 0.114) * 0.22
chords = [
    (30, [49, 54, 57, 61, 68], [73, 69, 68, 64, 61, 57, 64, 68]),
    (26, [50, 54, 57, 61, 66], [69, 66, 64, 61, 57, 62, 66, 69]),
    (33, [52, 57, 61, 68], [73, 69, 76, 73, 68, 64, 61, 68]),
    (28, [52, 56, 59, 64, 66], [71, 68, 64, 61, 59, 64, 66, 68]),
]
for bar in range(bars):
    idx = [0, 1, 2, 3, 0, 1, 3, 3][bar % 8]
    root, keys, arp = chords[idx]
    downtempo = bar in [16, 17, 18, 19]
    for i, pitch in enumerate(keys):
        send(
            music,
            bar * 4,
            pad(pitch, (i % 3) - 1),
            0.076 if not downtempo else 0.109,
            (i % 3 - 1) * 0.59,
        )
    for j in range(4):
        bt = bar * 4 + j
        if (not downtempo or j == 0) and (bar % 8 != 7 or j != 3):
            send(drums, bt, kick, 0.52 if not downtempo else 0.34)
        if j % 2 == 1 and not downtempo:
            send(drums, bt, snare, 0.265, 0.07)
        if not downtempo:
            send(drums, bt + 0.5, openhat, 0.198 if j % 2 == 0 else 0.27, 0.33)
            send(drums, bt + 0.75, hat, 0.11, -0.52)
            if bar >= 4:
                send(drums, bt + 0.25, hat, 0.108, -0.22)
            if bar % 4 == 3 and j == 3:
                for k in range(3):
                    send(
                        drums,
                        bt + 0.5 + k / 8,
                        snare,
                        0.078 + k * 0.018,
                        -0.36 + k * 0.31,
                    )
            for pos, pitch, length, gain in [
                (0.015, root, 0.38, 0.249),
                (0.436, root, 0.29, 0.18),
                (0.75, root + 12 if j in [0, 3] else root, 0.242, 0.137),
            ]:
                if bar % 8 != 7 or j != 3:
                    send(music, bt + pos, sub(pitch, length), gain)
        else:
            send(music, bt, sub(root, 0.97), 0.187)
    for step in range(8):
        if downtempo and step % 2 == 1:
            continue
        pos = bar * 4 + step / 2
        pitch = arp[step] if bar % 8 < 6 else arp[7 - step]
        if bar % 8 == 7 and step > 5:
            continue
        tone = lead(pitch, 0.32 if not downtempo else 1.2)
        send(music, pos, tone, 0.083 if step % 3 else 0.116, 0.31 * (-1) ** step)
        send(music, pos + 0.75, tone, 0.042, -0.66 * (-1) ** step)
        send(music, pos + 1.5, tone, 0.023, 0.63 * (-1) ** step)
    if (8 <= bar < 16 or bar >= 20) and bar % 8 != 7:
        for i in [0, 1.5, 2.5]:
            tone = lead(
                arp[0 if i == 0 else 2 if i == 1.5 else 6] + (12 if i == 0 else 0), 1
            )
            send(music, bar * 4 + i, tone, 0.075, 0.26)
            send(music, bar * 4 + i + 0.75, tone, 0.038, -0.6)
    if bar % 4 == 3:
        t = axis(beat * 2)
        send(
            drums,
            bar * 4 + 2,
            noise(t, 2900, 11500) * np.linspace(0, 1, len(t)) ** 2,
            0.058,
        )
for i in range(2):
    reverb = music[i].copy()
    for j in range(12):
        pos = int(S * rng.uniform(0.04, 0.43))
        music[i] += 0.041 * np.roll(reverb, pos)
    t = axis(duration) % beat
    music[i] *= 1 - 0.52 * exp(-t / 0.082)
song = np.tanh((music + drums) * 1.44) * 0.914
emit("midnight", song)
# Contact sounds use separate short layers for bass, glove and fabric.
for kind in [
    "knuckle",
    "boot",
    "parry",
    "step",
    "air",
    "burst",
    "bell",
    "land",
    "swerve",
]:
    t = axis(
        {"bell": 2.3, "air": 0.317, "step": 0.18, "swerve": 0.39, "burst": 0.997}.get(
            kind, 0.58
        )
    )

    def pitch(f, glide, curve, d):
        return sin(tau * (t * f + glide * (1 - exp(-t * curve)))) * env(t, 0.0011, d)

    if kind in ["knuckle", "boot", "land"]:
        b = kind == "boot"
        land = kind == "land"
        bass = pitch(
            54 if b or land else 84, 5.3 if b else 4.25, 57, 0.148 if b else 0.073
        )
        slap = 0.42 * noise(t, 203, 927) * env(t, 0.0005, 0.074) + 0.4 * noise(
            t, 931, 6800
        ) * env(t, 0.0006, 0.021)
        grain = noise(t, 2124, 8793) * env(t, 0.0003, 0.009)
        y = bass * 0.94 + slap + 0.32 * grain
        if land:
            y = (
                bass * 0.75
                + noise(t, 72, 371) * env(t, 0.001, 0.119) * 0.47
                + noise(t, 1035, 4678) * env(t, 0.002, 0.138) * 0.135
            )
    elif kind == "parry":
        y = 0.52 * noise(t, 210, 2600) * env(t, 0.004, 0.045) + 0.61 * pitch(
            146, 3, 78, 0.074
        )
        for f in [788, 1840, 2681, 3204]:
            y += 0.14 * pitch(f, 0.09, 134, 0.082)
    elif kind == "step":
        y = (
            0.39 * noise(t, 96, 543) * env(t, 0.002, 0.037)
            + 0.18 * noise(t, 1625, 8629) * env(t, 0.001, 0.035)
            + 0.48 * pitch(71, 1.7, 77, 0.037)
        )
    elif kind == "bell":
        y = sum(
            w * pitch(f, 0.016, 211, d)
            for w, f, d in [
                (1, 692, 0.66),
                (0.56, 1089, 0.51),
                (0.4, 1758, 0.46),
                (0.24, 2773, 0.23),
                (0.14, 4228, 0.17),
            ]
        )
        y += 0.45 * noise(t, 2000, 5348) * env(t, 0.002, 0.029)
    elif kind == "burst":
        y = (
            0.86 * pitch(41, 6, 22, 0.35)
            + 0.4 * noise(t, 68, 426) * env(t, 0.005, 0.245)
            + 0.23 * noise(t, 1600, 9937) * env(t, 0.002, 0.139)
        )
        for f in [218, 319, 329.1, 340]:
            y += 0.066 * pitch(f, 2, 56, 0.26)
    elif kind == "air" or kind == "swerve":
        s = 1 if kind == "air" else 1.67
        y = (0.43 * noise(t, 236, 606) + 0.26 * noise(t, 1038, 4844)) * np.exp(
            -(((t - 0.09 * s) / (0.048 * s)) ** 2)
        )
        y += 0.22 * pitch(72, 9, 7, 0.192)
    y *= np.minimum(1, (t[-1] - t) * 47)
    emit(kind, np.tanh(y * 1.3) * 0.815, 96000)
