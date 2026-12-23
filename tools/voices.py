"""Render the Vesper callouts and ring effects to public/art. See docs/Voices.md."""

import argparse
from hashlib import sha256
from pathlib import Path

import av
import numpy as np
from scipy.ndimage import uniform_filter1d
from scipy.signal import butter, fftconvolve, resample_poly, sosfilt

RATE = 44100
TAU = np.pi * 2
OUTPUT = Path("public/art")

# Kokoro 1.0 model token IDs for the phones used in these lines. Direct phone
# input gives repeatable stress and attack consonants without a TTS frontend.
PHONES = {
    ".": 4,
    "!": 5,
    "?": 6,
    "A": 24,
    "m": 55,
    "ð": 81,
    "ɡ": 92,
    "ŋ": 112,
    "ʊ": 135,
    " ": 16,
    "I": 25,
    "O": 31,
    "W": 39,
    "b": 44,
    "d": 46,
    "f": 48,
    "h": 50,
    "i": 51,
    "j": 52,
    "k": 53,
    "l": 54,
    "n": 56,
    "p": 58,
    "s": 61,
    "t": 62,
    "u": 63,
    "v": 64,
    "w": 65,
    "z": 68,
    "ɑ": 69,
    "æ": 72,
    "ɔ": 76,
    "ə": 83,
    "ɚ": 85,
    "ɛ": 86,
    "ɜ": 87,
    "ɪ": 102,
    "ɹ": 123,
    "ʃ": 131,
    "ʌ": 138,
    "ˈ": 156,
    "ˌ": 157,
    "ː": 158,
}
CAST = {
    "announcer": ("am_fenrir", "am_michael", 0.55),
    "kaia": ("af_bella", "af_heart", 0.70),
    "elara": ("bf_emma", "bf_isabella", 0.79),
    "rumi": ("af_sky", "af_nova", 0.70),
    "zuri": ("af_kore", "af_aoede", 0.76),
    "veyra": ("bf_lily", "bf_alice", 0.68),
    "tara": ("af_sarah", "af_river", 0.71),
}

# File, phonetic line, cadence, pitch multiplier
LINES = [
    ("round1", "ɹˈWnd wˈʌn!", 1.08, 0.923),
    ("round2", "ɹˈWnd tˈu!", 1.08, 0.924),
    ("finalround", "fˈInəl ɹˈWnd!", 1.06, 0.929),
    ("fight", "fˈIt!", 0.89, 0.943),
    ("knockout", "nˈɑkˌWt!", 0.875, 0.918),
    ("perfect", "pˈɜɹfɪkt!", 0.925, 0.930),
    ("victory", "vˈɪktəɹi!", 0.920, 0.937),
    ("defeat", "dɪfˈit.", 0.925, 0.900),
    ("kaia-intro", "kˈip ˈʌp!", 1.00, 1.043),
    ("kaia-win", "stˈɪl tˈu slˈO.", 1.061, 1.027),
    ("kaia-ult", "skˈɑɹɹlət ɹˈʌʃ!", 1.012, 1.034),
    ("kaia-attack", "hjˈɑ!", 1.14, 1.100),
    ("kaia-hurt", "ˈʌh!", 1.15, 1.014),
    # Leave room for the second fighter's line when Elara opens on the left.
    ("elara-intro", "fˈInd jɔː bˈæləns.", 1.36, 0.980),
    ("elara-win", "æt ˈiːz.", 0.995, 0.970),
    ("elara-ult", "lˈuːnɚɹ ɪklˈɪps!", 1.061, 1.028),
    ("elara-attack", "hˈɛ!", 1.14, 1.030),
    ("elara-hurt", "ˈɑ!", 1.15, 1.024),
    ("rumi-intro", "hˈɪɹ ðæt bˈit?", 1.139, 1.064),
    ("rumi-win", "ɹˈɪŋ ðə bˈɛl!", 1.065, 1.058),
    ("rumi-ult", "ʃˈʊɡɚɹ kɹˈæʃ!", 1.005, 1.072),
    ("rumi-attack", "hˈI!", 1.13, 1.120),
    ("rumi-hurt", "ˈæh!", 1.16, 1.083),
    ("zuri-intro", "fˈil ðə ɹˈɪðəm.", 1.135, 0.981),
    ("zuri-win", "wˈʌn mɔɹ sˈɔŋ!", 1.125, 0.989),
    ("zuri-ult", "sˈOlɚɹ spˈIɹəl!", 1.015, 1.008),
    ("zuri-attack", "hˈʊ!", 1.075, 1.016),
    ("zuri-hurt", "ˈʌ!", 1.19, 0.948),
    ("veyra-intro", "ʃˈO mi.", 1.129, 0.961),
    ("veyra-win", "Il ɹɪmˈɛmbə.", 1.074, 0.947),
    ("veyra-ult", "blˈæk ˈIɹɪs!", 0.988, 0.975),
    ("veyra-attack", "sˈɑ!", 1.1, 1.050),
    ("veyra-hurt", "ˈɛh!", 1.125, 0.945),
    ("tara-intro", "hˈOld jɔɹ ɡɹˈWnd.", 1.234, 0.964),
    ("tara-win", "ðə ɡˈAt ɪz ˈOpən.", 1.128, 0.962),
    ("tara-ult", "tˈɛmpəl kwˈAk!", 1.019, 0.988),
    ("tara-attack", "hˈɑ!", 1.04, 0.951),
    ("tara-hurt", "ˈʊh!", 1.12, 0.922),
]


def ticks(seconds):
    return round(seconds * RATE)


def axis(seconds):
    return np.arange(ticks(seconds), dtype=float) / RATE


def band(x, low, high):
    return sosfilt(butter(2, [low, high], fs=RATE, btype="bandpass", output="sos"), x)


def env(t, rise, decay):
    u = np.maximum(t, 0)
    return (1 - np.exp(-u / rise)) * np.exp(-u / decay)


def ring(t, frequency, dive, decay, rise=0.001):
    phase = t * frequency + dive * (1 - np.exp(-np.maximum(0, t) * 72))
    return np.sin(TAU * phase) * env(t, rise, decay)


def noise(rng, t, low, high):
    y = band(rng.standard_normal(t.size), low, high)
    return y / np.std(y)


def fade(x, seconds=0.025):
    n = min(ticks(seconds), len(x))
    x[-n:] *= np.linspace(1, 0, n)
    return x


def emit(name, signal, rate=96000):
    """Mono lets the game pan impacts. Leave headroom for MP3 reconstruction."""
    y = fade(band(signal, 32, 15800), 0.030)
    y *= 0.762 / np.max(np.abs(y))
    output = OUTPUT / (name + ".mp3")
    with av.open(str(output), "w", format="mp3") as container:
        stream = container.add_stream("libmp3lame", rate=RATE)
        stream.cctx.layout = "mono"
        stream.cctx.bit_rate = rate
        for offset in range(0, len(y), 1152):
            data = np.ascontiguousarray(y[None, offset : offset + 1152], np.float32)
            frame = av.AudioFrame.from_ndarray(data, format="fltp", layout="mono")
            frame.sample_rate = RATE
            frame.pts = offset
            container.mux(stream.encode(frame))
        container.mux(stream.encode())
    with av.open(str(output)) as container:
        check = np.concatenate([f.to_ndarray()[0] for f in container.decode(audio=0)])
    peak = np.max(np.abs(check))
    rms = np.sqrt(np.mean(check**2))
    if not (len(check) == len(y) and 0.25 < peak < 0.999 and rms > 0.045):
        raise ValueError(
            f"{name} failed level or length check: {len(check)}, {peak}, {rms}"
        )
    print(f"{name:14} {len(check) / RATE:.3f}s   peak {peak:.3f}   rms {rms:.3f}")


def contacts():
    # Breaking guard. A blunt central crack opens into a spray of smaller
    # hard fragments, then the square metal frame under the ring resonates.
    rng = np.random.default_rng(3097)
    t = axis(0.78)
    y = 0.99 * ring(t, 93, 4.6, 0.119)
    y += 0.89 * noise(rng, t, 290, 2100) * env(t, 0.0006, 0.031)
    y += 0.42 * noise(rng, t, 1700, 12200) * env(t, 0.00035, 0.05)
    for f in (261, 389, 467, 753, 1043):
        y += 0.117 * ring(t - 0.016, f, 1.5, 0.182)
    for _ in range(49):
        offset = 0.013 + rng.random() ** 2 * 0.347
        f = rng.uniform(840, 3970)
        d = rng.uniform(0.018, 0.095)
        u = t - offset
        y += (0.1 - offset * 0.19) * (
            ring(u, f, 0.32, d)
            + 0.45 * ring(u, 1.71 * f, 0.12, d * 0.56)
            + 0.61 * noise(rng, t, 2970, 8670) * env(u, 0.0004, d * 0.042)
        )
    emit("shatter", np.tanh(1.54 * y))

    # Perfect guard. Catch and release, two tuned pitches just far enough
    # apart for the second to read as the cue to counter.
    t = axis(0.84)
    y = 0.69 * ring(t, 134, 3.9, 0.057)
    y += 0.73 * noise(rng, t, 1120, 9900) * env(t, 0.0004, 0.022)
    for wait, fundamental, level in [(0, 659.25, 0.88), (0.067, 987.77, 0.76)]:
        for ratio, gain, life in [
            (1, 0.52, 0.205),
            (2.015, 0.22, 0.128),
            (2.91, 0.13, 0.095),
            (4.117, 0.07, 0.067),
            (6.89, 0.06, 0.025),
        ]:
            y += level * gain * ring(t - wait, fundamental * ratio, 0.14, life)
    emit("chime", np.tanh(y * 1.45))

    # Throw. Shoulder thump, then the deck flexes and feet slap down.
    t = axis(0.88)
    y = 0.99 * ring(t, 49, 4.2, 0.194) + 0.36 * ring(t, 103, 3.8, 0.136)
    for wait, scale in [(0, 1.0), (0.089, 0.47), (0.207, 0.21)]:
        u = t - wait
        y += scale * (
            0.7 * ring(u, 121, 5.1, 0.042)
            + 0.65 * noise(rng, t, 226, 840) * env(u, 0.0011, 0.058)
            + 0.4 * noise(rng, t, 1090, 5420) * env(u, 0.0007, 0.028)
        )
    y += 0.29 * noise(rng, t, 73, 483) * env(t, 0.005, 0.21)
    y += 0.17 * noise(rng, t, 820, 3270) * env(t - 0.04, 0.014, 0.132)
    emit("slam", np.tanh(y * 1.65))

    # Ultimate. Pull an ascending chord through a rush of air and collapse
    # it into a sub pulse. Leave a pocket in the mids for the spoken line.
    t = axis(1.26)
    hit = 0.396
    y = 0.34 * ring(t, 97, 5.8, 0.16)
    level = np.exp(-(((t - hit) / 0.209) ** 2))
    y += 0.39 * noise(rng, t, 103, 556) * level
    y += 0.11 * noise(rng, t, 3800, 8600) * level
    for f in (110, 164.81, 220.4, 327, 439.7):
        phase = TAU * f * (0.85 * t + 1.45 * t**3)
        y += 0.145 * np.sin(phase) * level * np.clip((hit - t) / 0.049, 0, 1)
    u = t - hit
    y += ring(u, 43, 6.8, 0.225) + 0.4 * ring(u, 85, 4.6, 0.179)
    y += 0.22 * noise(rng, t, 80, 790) * env(u, 0.001, 0.24)
    y += 0.27 * noise(rng, t, 1276, 7100) * env(u, 0.0008, 0.12)
    for f in (329.63, 659.25, 987.77, 1318.5):
        y += 0.095 * ring(u, f, 1.45, 0.252, 0.0042)
    emit("surge", np.tanh(1.22 * y))


def signatures():
    """Short windup motifs in the palette of Midnight's F-sharp minor loop."""
    rng = np.random.default_rng(1456)
    t = axis(0.68)
    # Redline, engine rasp and an ascending fifth.
    speed = 149 * t + 513 * np.minimum(t, 0.31) ** 2
    y = np.sin(TAU * speed) + 0.37 * np.sin(TAU * 2.005 * speed)
    y = np.tanh(y * 2.15) * env(t, 0.026, 0.136)
    y += noise(rng, t, 700, 4800) * 0.38 * env(t, 0.008, 0.094)
    emit("kaia-art", y + 0.51 * ring(t - 0.124, 554, 0.32, 0.077))

    # Moonfall, cold overlapping chimes with a long brushed attack.
    y = noise(rng, t, 4800, 9700) * 0.29 * env(t, 0.034, 0.132)
    for i, f in enumerate((1108.73, 1318.51, 1760, 2217.46)):
        u = t - i * 0.053
        y += ring(u, f, 0.12, 0.109, 0.012) + 0.16 * ring(u, f * 2.74, 0.81, 0.04)
    emit("elara-art", y)

    # Heartbreaker, a double pulse and a short upward boxing bell.
    y = ring(t, 104, 3.7, 0.058) + 0.84 * ring(t - 0.1, 137, 4.2, 0.065)
    for i, f in enumerate((659.26, 880, 1108.73)):
        u = t - 0.031 * i - 0.083
        y += 0.27 * ring(u, f, 0.18, 0.082) + 0.115 * ring(u, 2.12 * f, 0.36, 0.08)
    emit("rumi-art", y)

    # Sunwheel, struck wire and the metallic shake of a frame drum.
    y = np.zeros_like(t)
    for i, f in enumerate((185, 277.18, 369.99)):
        u = t - i * 0.107
        y += ring(u, f, 0.824, 0.088) + 0.52 * ring(u, f * 2.016, 0.28, 0.063)
        y += 0.31 * noise(rng, t, 2800, 11000) * env(u, 0.002, 0.036)
    emit("zuri-art", y)

    # Glass reversal, inhale into a brittle mirrored cascade.
    y = np.zeros_like(t)
    for i, f in enumerate((1318.51, 1108.73, 739.99, 1108.73, 1318.51)):
        u = t - 0.046 * i
        y += ring(u, f, -0.76, 0.088) + 0.27 * ring(u, f * 3.03, 0.24, 0.081)
    emit(
        "veyra-art", y + 0.42 * noise(rng, t, 980, 6400) * env(0.186 - t, 0.003, 0.042)
    )

    # Citadel, a low struck drum under an inharmonic bronze peal.
    y = 1.2 * ring(t, 92.5, 4.61, 0.151)
    for ratio, gain in ((1, 0.67), (2.05, 0.42), (2.81, 0.19), (5.09, 0.14)):
        y += gain * ring(t - 0.094, 277.18 * ratio, 0.14, 0.174)
    emit("tara-art", y)


def checked_model(path, expected):
    with path.open("rb") as handle:
        digest = sha256()
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    if digest.hexdigest() != expected:
        raise ValueError(f"Unexpected model file {path}. See docs/Voices.md.")
    return path


def takes(folder):
    import onnxruntime as ort

    ort.disable_telemetry_events()
    opts = ort.SessionOptions()
    opts.intra_op_num_threads = 2
    opts.inter_op_num_threads = 1
    model = checked_model(
        folder / "kokoro-v1.0.onnx",
        "7d5df8ecf7d4b1878015a32686053fd0eebe2bc377234608764cc0ef3636a6c5",
    )
    pack = checked_model(
        folder / "voices-v1.0.bin",
        "bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d",
    )
    session = ort.InferenceSession(str(model), opts, providers=["CPUExecutionProvider"])
    with np.load(pack, allow_pickle=False) as styles:
        for name, line, pace, pitch in LINES:
            role = name.split("-")[0] if "-" in name else "announcer"
            left, right, weight = CAST[role]
            style = (
                weight * styles[left][len(line)]
                + (1 - weight) * styles[right][len(line)]
            )
            (raw,) = session.run(
                None,
                {
                    "tokens": np.array(
                        [[0, *[PHONES[c] for c in line], 0]], dtype=np.int64
                    ),
                    "speed": np.array([pace], dtype=np.float32),
                    "style": style,
                },
            )
            # Preserve quiet initial consonants and reject prediction silence.
            y = resample_poly(raw.astype(float), 147, 80)
            active = np.flatnonzero(np.abs(y) > np.max(np.abs(y)) * 0.0135)
            if not len(active):
                raise ValueError(f"Silent voice {name}")
            i, j = max(0, active[0] - ticks(0.022)), active[-1] + ticks(0.027)
            yield name, role, fade(y[i:j], 0.014), pitch


def hall(y, tail, amount):
    # Simulate the first slap back from the other side of the platform.
    # A short, filtered noise tail adds size without muddying the next word.
    t = axis(tail)
    rng = np.random.default_rng(747)
    reflections = noise(rng, t, 160, 4900) * env(t - 0.021, 0.009, tail / 4.6)
    reflections *= amount / np.sqrt(np.sum(reflections**2))
    for dt, level in ((0.034, 0.43), (0.073, 0.49), (0.133, 0.27)):
        if dt < tail:
            reflections[ticks(dt)] += amount * level
    reflections[0] = 1
    return fftconvolve(y, reflections)


def master(name, role, voice, pitch):
    is_call = role == "announcer"
    cry = name.endswith(("-attack", "-hurt"))
    power = name.endswith("-ult")
    if is_call:
        pitch *= 0.944
    # Shape the forward projection of shouted vowels, drop pitch quickly
    # for a hit reaction and leave calm one-liners at a steady inflection.
    n = len(voice)
    if cry:
        n = min(n, ticks(0.305 if name.endswith("attack") else 0.23))
        curve = (
            [1.04, 1.13, 1.03, 0.91]
            if name.endswith("attack")
            else [1.16, 1.08, 0.92, 0.8]
        )
    elif is_call or power:
        curve = [0.985, 1.046, 1.035, 0.941]
    else:
        curve = [1.0, 1.0]
    u = np.linspace(0, 1, round(n / pitch))
    steps = np.interp(u, np.linspace(0, 1, len(curve)), curve)
    positions = np.cumsum(steps)
    y = np.interp(positions * ((n - 1) / positions[-1]), np.arange(n), voice[:n])
    y = band(y, 68 if is_call else 93, 10600)
    if cry:
        y = fade(y, 0.07)
    # Tighten dynamics across both syllables and raise intelligibility
    # against the kick drums and bass on small mobile speakers.
    y /= np.sqrt(np.mean(y * y))
    y += 0.28 * band(y, 1500, 4800)
    rms = np.sqrt(np.maximum(0, uniform_filter1d(y * y, ticks(0.069))))
    y *= (0.38 + rms) ** -0.62
    if is_call:
        y += 0.29 * np.tanh(band(y, 95, 385) * 2.7)
    if cry:
        t = np.arange(y.size) / RATE
        y += (
            noise(np.random.default_rng(74), t, 700, 4900) * env(t, 0.004, 0.063) * 0.35
        )
    y = np.tanh(y * (0.68 if is_call else 0.73))
    y = hall(
        y,
        0.34 if is_call or power else 0.12 if cry else 0.21,
        0.154 if is_call or power else 0.098,
    )
    return np.tanh(y * 1.22)


if __name__ == "__main__":
    cli = argparse.ArgumentParser(
        description="Render Vesper’s synthesized voices and impact cues."
    )
    cli.add_argument(
        "folder",
        type=Path,
        nargs="?",
        help="Kokoro model folder. Omit for effects only.",
    )
    args = cli.parse_args()
    contacts()
    signatures()
    if args.folder:
        for filename, character, dry, shift in takes(args.folder):
            emit(filename, master(filename, character, dry, shift))
