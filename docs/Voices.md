# Vesper’s voices and ring sounds

The game plays small local MP3 files. Speech synthesis runs only when someone
rebuilds the audio. Matches work offline without a microphone, voice service
or model download.

## Performances

Vesper’s announcer and all six fighters use synthetic voices. The announcer calls
the rounds, the start, the knockout, a perfect round and the match result.
Kaia projects her words over the beat. Elara uses a lower register and
longer vowels. Each has separate attack and hit reactions.

| Fighter | Entrance           | Victory           | Ultimate       |
| ------- | ------------------ | ----------------- | -------------- |
| Kaia    | Keep up!           | Still too slow.   | Scarlet Rush!  |
| Elara   | Find your balance. | At ease.          | Lunar Eclipse! |
| Rumi    | Hear that beat?    | Ring the bell!    | Sugar Crash!   |
| Zuri    | Feel the rhythm.   | One more song!    | Solar Spiral!  |
| Veyra   | Show me.           | I’ll remember.    | Black Iris!    |
| Tara    | Hold your ground.  | The gate is open. | Temple Quake!  |

The lines were written for Vesper. [Hexgrad’s Kokoro-82M v1.0](https://huggingface.co/hexgrad/Kokoro-82M)
provides the base voices under Apache-2.0. See its [training credits](https://huggingface.co/hexgrad/Kokoro-82M#creative-commons-attribution)
and [voice list](https://huggingface.co/hexgrad/Kokoro-82M/blob/main/VOICES.md).
The generator blends Fenrir and Michael for the announcer, Bella and Heart
for Kaia, Emma and Isabella for Elara, Sky and Nova for Rumi, Kore and Aoede
for Zuri, Lily and Alice for Veyra, and Sarah and River for Tara. It controls stress and timing
with phonetic input, shapes pitch, balances syllable levels and adds short
reflections. Only the rendered clips ship in the game.

The four extra ring sounds use oscillators and seeded, filtered noise.
`shatter` breaks the guard with a shower of fragments, `chime` answers a
perfect guard with two pitches, `slam` adds the deck’s response to a throw
and `surge` rises into an impact 396 ms after the ultimate starts.

Each fighter also gets a separate 680 ms cue at the start of her signature.
Redline revs up. Moonfall rings like wind chimes. Heartbreaker starts with a
double heartbeat, Sunwheel with a plucked string and a frame drum. Glass
reversal plays a mirrored phrase. Citadel strikes a low drum and bronze bell.
The game loads these effects for the current pair on demand. Muting voices
keeps the timing cues audible.

## Rebuild

From the repository root, use a separate Python 3.12 environment and the
[model files published by kokoro-onnx](https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0).
The generator verifies both model downloads against pinned SHA-256 digests
before loading them. Keep those files out of `public` and the release archives.

```sh
python3.12 -m venv .temp/voice-env
. .temp/voice-env/bin/activate
python -m pip install -r tools/requirements.txt onnxruntime==1.32.0
mkdir -p .temp/voice-models
base=https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0
for name in kokoro-v1.0.onnx voices-v1.0.bin
do
  curl --fail --location "$base/$name" --output ".temp/voice-models/$name"
done
python tools/voices.py .temp/voice-models
```

For the four ring sounds and six signature cues alone, run `python tools/voices.py` with the ordinary
art dependencies from `tools/requirements.txt`. Each render decodes its MP3
again to check duration, peak level and energy. Files use mono 44.1 kHz at
96 kb/s so that the game can pan them toward the active fighter. Run
`npm run package` after changing the clips to refresh the standalone release.
