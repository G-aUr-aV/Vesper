"""Mux frames from tools/takes.mjs with the event-timed in-game soundtrack."""

import argparse
import av
import json
from fractions import Fraction
from pathlib import Path
import numpy as np

R = 44100
rate = 60
cli = argparse.ArgumentParser(description=__doc__)
cli.add_argument(
    "output", type=Path, nargs="?", default=Path("release/Vesper-Exhibition.mp4")
)
cli.add_argument("limit", type=int, nargs="?")
cli.add_argument(
    "--takes", type=Path, nargs="+", help="Consecutive full takes from frame zero"
)
options = cli.parse_args()
filename = options.output
filename.parent.mkdir(exist_ok=True)
frames, audio = [], []
for source in options.takes or [Path(".temp/reel")]:
    take = sorted(source.glob("f*.jpg"))
    if not take:
        raise RuntimeError(f"No frames in {source}")
    for i, frame in enumerate(take):
        if frame.stem != "f%04d" % i:
            raise RuntimeError(f"Missing frame {i} in {source}")
    record = json.loads((source / "log.json").read_text())
    offset = len(frames) + record["intro"]
    end = len(frames) + len(take)
    # Mix the score continuously. Voice and impact cues belong to their
    # own fight, including any explicit cutoffs issued by the announcer.
    for t, kind, params, stop in record["audio"]:
        if t + offset >= end:
            continue
        audio.append(
            (
                t + offset,
                kind,
                params,
                min(end, stop + offset) if stop is not None else end,
            )
        )
    frames.extend(take)
if options.limit is not None:
    frames = frames[: options.limit]
elif not options.takes and len(frames) != 1455:
    raise RuntimeError(f"Expected all frames. Found {len(frames)}")


def load(name):
    with av.open("public/art/" + name + ".mp3") as stream:
        return np.concatenate([p.to_ndarray() for p in stream.decode(audio=0)], axis=1)


def sound():
    length = int(round(len(frames) * R / rate))
    music = load("midnight")
    song = (
        np.tile(music, (1, (length + music.shape[1] - 1) // music.shape[1]))[:, :length]
        * 0.435
    )
    data = {}

    def sample(name, gain=0.63, speed=1, pan=0, offset=0):
        if name not in data:
            data[name] = load(name)
        buf = data[name]
        if buf.shape[0] == 1:
            buf = np.repeat(buf, 2, axis=0)
        times = np.arange(0, buf.shape[1] - 1, speed)
        ix = times.astype(int)
        w = times - ix
        wave = buf[:, ix] * (1 - w) + buf[:, ix + 1] * w
        wave *= np.array([[np.sqrt(1 - pan)], [np.sqrt(1 + pan)]]) * gain
        return wave, int(offset * R)

    def beep(f=573, hz=992, gain=0.109, delay=0):
        t = np.arange(round(0.18 * R)) / R
        freqs = f * (hz / f) ** np.clip(t / 0.042, 0, 1)
        phase = np.cumsum(freqs) * 2 * np.pi / R
        y = np.arcsin(np.sin(phase)) * 2 / np.pi
        y *= np.minimum(t / 0.003, 1) * gain * np.exp(-np.maximum(t - 0.003, 0) * 53)
        return np.stack([y, y]), int(delay * R)

    for tick, kind, params, stop in audio:
        if tick >= len(frames):
            continue
        y, start = (sample if kind == "sample" else beep)(*params)
        a = start + round(tick * R / rate)
        b = min(length, y.shape[1] + a)
        if stop is not None and b >= round(stop * R / rate):
            b = round(stop * R / rate)
            fade = min(260, b - a)
            if fade > 0:
                y[:, b - a - fade : b - a] *= np.linspace(1, 0, fade)
        if a < b:
            song[:, a:b] += y[:, : b - a]
    song = np.tanh(song * 0.95) * 0.936
    ramp = min(int(0.17 * R), length)
    song[:, -ramp:] *= np.linspace(1, 0, ramp)
    print("sound", song.shape, round(song.max(), 3), round(song.std(), 3), flush=True)
    return np.ascontiguousarray(song, np.float32)


def read_frame(path):
    with av.open(str(path), format="mjpeg") as source_file:
        return next(source_file.decode(video=0)).reformat(format="rgb24")


def export():
    track = sound()
    with av.open(str(filename), "w", options={"movflags": "+faststart"}) as mux:
        mux.metadata["title"] = "Vesper — Aftershock"
        mux.metadata["comment"] = (
            "In-engine exhibition. Deterministic frame capture at 60 Hz."
        )
        video = mux.add_stream("libx264", rate=rate)
        first = read_frame(frames[0])
        video.cctx.width, video.cctx.height = first.width, first.height
        video.cctx.pix_fmt = "yuv420p"
        video.cctx.options = {
            "preset": "fast",
            "crf": "19",
            "tune": "animation",
            "profile": "high",
            "threads": "4",
            "g": "120",
        }
        sound_stream = mux.add_stream("aac", rate=R)
        sound_stream.cctx.bit_rate = 176000
        pos = 0
        for i, path in enumerate(frames):
            picture = first if i == 0 else read_frame(path)
            picture.pict_type = av.video.frame.PictureType.NONE
            picture.pts = i
            picture.time_base = Fraction(1, rate)
            for packet in video.encode(picture):
                mux.mux(packet)
            while pos < (i + 1) * R / rate and pos < track.shape[1]:
                chunk = np.ascontiguousarray(track[:, pos : pos + 1024])
                z = av.AudioFrame.from_ndarray(chunk, layout="stereo", format="fltp")
                z.sample_rate = R
                z.pts = pos
                z.time_base = Fraction(1, R)
                for packet in sound_stream.encode(z):
                    mux.mux(packet)
                pos += 1024
            if i % 300 == 0:
                print("frame", i, flush=True)
        for stream in (video, sound_stream):
            for p in stream.encode():
                mux.mux(p)
    with av.open(str(filename)) as test:
        movie = test.streams.video[0]
        assert movie.frames == len(frames)
        assert test.streams.audio[0].duration > 0
        assert movie.average_rate == rate
        print(
            filename,
            round(test.duration / av.time_base, 3),
            "seconds",
            movie.frames,
            "frames",
            filename.stat().st_size,
            "bytes",
        )


if __name__ == "__main__":
    export()
