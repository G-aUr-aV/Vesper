# Development and verification

## Build and package

Use Node.js 24, npm, `zip` and `unzip`. Run all commands from the project root. The source archive supplies the ready-to-use models, stage, sound and art inputs.

```sh
npm ci
npm test
npm run dev
```

Run `npm run package` to type-check, build and export the static site, single-file game, Worker and source archive. Preview the production build with `npm run preview`. Run `(cd release && sha256sum -c SHA256SUMS)` on Linux or `(cd release && shasum -a 256 -c SHA256SUMS)` on macOS. The ZIP intended for static hosting has `index.html` at its root. Leave the other files alongside it. The source ZIP and movie are separate downloads.

## How the game runs

- **Combat.** `src/sim/fight.ts` resolves movement, guard height, startup, contact, recovery, buffered inputs and hit reactions at 60 ticks per second. A jump retains its direction through hit pause. Its arc continues across air attacks. A launcher allows a chase or strike, with diminishing lift and a maximum of three airborne contacts. `src/sim/exhibition.ts` supplies controller inputs for the demo and the FPS test.
- **Meter and traits.** Half a bar buys a Surge, which cancels a strike that landed, or a Break, which ends a combo. `Fight.surge`, `Fight.burst` and `Fight.blast` hold the rules. Each fighter’s trait keeps its count in `flow` and `spark` on the combatant, so a rollback snapshot carries it. Names, lines and rush strikes live in `roster` in `src/sim/moves.ts`.
- **Combos.** A hit counts toward a combo only if the rival was still reeling. `scaling` lowers the damage of each later hit. Once the next strike of a named string starts after a clean hit, the rival stays in hit stun until it arrives. A body can crumple once and hit the ring light once per combo.
- **Even seats.** Both players move from where the other stood at the start of the tick. Anything one side does to the other waits in `reach` until both have moved, and both blows of a trade use the state from before either landed. `tests/tempo.test.mjs` swaps the seats and expects the mirrored fight.
- **Controls.** `src/controls.ts` reads independent touch points, gamepads and the keyboard. Moving the stick up or diagonally up triggers one jump. Bring it down to rearm. Down sidesteps, and down with Guard covers low attacks. Hold direction with the left thumb while using the right for attacks. See the [input table](../README.md#play).
- **Motion.** `src/render/pose.ts` interpolates movement between combat ticks. A planted foot stays anchored as the hip turns. Dash poses load the rear leg, drive forward and catch the landing. `src/render/disciplines.ts` supplies the new stances and attack poses. The rig solves shoulder, elbow, hip and knee targets in the same skeleton space for all six fighters. `src/render/strand.ts` then hangs hair, sashes and coat tails from the finished pose: short chains of points with a spring toward their sculpted shape, real weight, the arena’s wind, and a body and floor they can’t pass through. It runs in fixed steps, so 30, 60 and 120 Hz screens agree, and it never changes a hit. Hit pause intentionally holds contact for a few simulation ticks.
- **Fighters.** Each fighter has a skinned mesh, one atlas and three index sets. At reduced detail the body keeps its UVs, rig and motion. The illustrated face follows a shaped head. Colors are prepared offline. See [art direction and prompts](Art.md).
- **Faces.** `src/render/face.ts` chooses one of nine pairs of eyes and ten mouths from what a fighter is doing, how much health she has, how the round went and how loud her own voice line is right now. The pictures sit on a second sheet per fighter, `<id>-face.webp`, which `python tools/faces.py` derives from the painting in her atlas. The shader in `src/render/skin.ts` reads the sheet instead of the atlas inside two small windows, so a face costs no extra draw call. If a sheet is missing, she keeps the painted expression. The hosted Worker carries the sheets in a smaller encoding.
- **Assets.** The hosted game requests the selected pair first. Other rigs load as needed. The active pair and one recently used costume atlas can stay on the GPU. A mirror has its own skeleton and recolorable vertex data. It shares the source texture. `tools/pack.mjs` packs only the production GLBs using meshoptimizer and WebP. It decodes every stream during the build and checks joint data, UVs, ink, winding and all detail levels. The maximum allowed position error is 16 micrometers. `src/render/model.ts` uses the JavaScript decoder if WebAssembly is unavailable.
- **Rendering.** Three.js uses hardware WebGPU when available and supports WebGL 2. The loader rehearses a hit to prepare both rigs, the mat and effects. At the Speed level a fight takes few draw calls, with more from Balanced up for reflections, cast shadows, weather and glow. The train at Koi Express adds one while it is in view. Trails and hits share one indexed draw. `src/render/skin.ts` sends each fighter’s 33 bone transforms as a uniform array on both backends. There is no shadow map. The reflection and the shadow are the same mesh drawn flat or upside down with a small index set.
- **Developing the picture.** `src/render/finish.ts` draws the scene with room above white, lets its brightest parts bleed into their surroundings, grades it with one `Mood` per arena and bends the lens for the blows that decide a round. Where the scene is drawn with one sample per pixel, the same pass smooths its edges. The Speed level leaves out the glow. `src/render/focus.ts` blurs each panorama twice while it loads, a little for a fight and a lot for a close-up, so no frame has to. `src/render/mirror.ts` is the sky a polished floor sees.
- **Big moments.** `src/render/graphic.ts` replaces the arena with a drawing: two halves of a card before a match, and the emblem, the speed lines and one enormous word for each blow of an ultimate. `film()` in `src/render/stage.ts` holds the shots, and `finales` in `src/sim/moves.ts` the blows.
- **Light.** `src/render/light.ts` holds the sun or moon, the far glow and the floor tint of each panorama, and one set of uniforms lights both fighters. The normals and the sky openness it needs are baked into the GLBs by `tools/relief.mjs`, so the shader does two dot products and a few mixes per pixel. `src/render/weather.ts` computes every raindrop, petal and flake on the graphics card from the clock and a seed.
- **Falls.** A signature, a rush finisher or a throw finisher sets `felled` on the one who goes down. She stays down 22 ticks longer, and the CPU waits with her. `SLAM` in `src/sim/moves.ts` is the tick on which a body meets the floor. The pose, the sound, the dust and the camera all read it.
- **Results.** `src/tally.ts` adds up damage, accuracy, combos and reads from the same cues that drive the sound. `Career.grades` keeps the best grade per fighter.
- **Music.** `themes` in `src/sound.ts` gives each arena a track. Only the one that plays is decoded, since a minute of music takes about 20 MB of memory. A pause or a knockout closes a low-pass filter over it. An arena whose track is missing borrows the Midnight District theme, which is how the hosted Worker stays under its 10 MB limit.
- **Ambience.** `src/ambience.ts` works out the sound of each place from noise and a few filters: waves, wind, drizzle, crickets, a far city, and the train. Nothing is downloaded for it. The desk makes a bed in slices of a few milliseconds after the arena is chosen and plays it about 16 dB under the music. It hears a heavy blow and the passing train through `breathe`.
- **Interface and audio.** The browser draws the HUD and touch controls at the display's own resolution. Web Audio starts after a gesture. Preferences use local storage when available. Solo and same-device play run offline. The [online lobby](Online.md) uses a same-origin Worker and D1. See [Voices](Voices.md) for the optional audio generator.
- **Progression.** `src/progress.ts` records matches and unique drill clears in `vesper.career.1`. Between fights, Arcade and Survival store separate checkpoints per character. Practice demonstrations and online matches give no campaign XP.
- **Story.** `src/story.ts` holds every line of Arcade as data: who speaks, the shot, her pose and her face. Each ordered pair of fighters has its own before and after. `src/drama.ts` plays a scene in fixed ticks and knows nothing about the screen, so `tests/story.test.mjs` can read all of them through. `src/render/acting.ts` holds the gestures, the stage frames the shots and `src/ui/captions.ts` shows the words.
- **The last opponent.** Vesper is a full entry in `roster`, but `identities` lists only the six who can be picked, so nothing online can choose her. Her own four strikes are `nightfall`, `comet`, `eventide` and `moonrise`. `afterlight` in `src/sim/fight.ts` is her rule: at half health the sky goes out, and each clean hit returns as a fainter echo that can never end a round. Her share of both follows the chosen level. `src/render/model.ts` draws her body on a blank page of Veyra’s file and lights it with the night sky in `src/render/evening.ts`, so her only download is a portrait.
- **Replays.** `src/replay.ts` saves a match as its options and both players’ inputs, run-length coded, with a checksum of the last tick. `Playback` runs the same `Fight` again, keeps a copy every few seconds to seek from, and lists the moments worth marking. A tape that no longer ends the way it did is taken off the shelf instead of showing a fight that never happened, so a change to the rules retires old tapes by itself. `src/orbit.ts` is the free camera and the director of the highlights, in plain numbers that `tests/orbit.test.mjs` can check. `src/ui/cinema.ts` is the viewer. `stage.rig` lets it stand in for the match camera, and `stage.poster` draws one large frame for a picture. `src/film.ts` prints the name plate and the wordmark, and records clips with `MediaRecorder` from a canvas that stays on the device.
- **Training.** `src/training.ts` drives lessons through the ordinary input buffer at half speed. The lab shows frame timing, damage and recent commands. The last drill times each signature against a scripted rival. The input and the opponent’s response must both be correct. The five valid simulation ticks run at quarter speed until the player acts. This gives a 333 ms response window. An ordinary fight never slows for this cue. The one-thumb Guard gesture commits only when released over Jab or Cross.
- **Arenas.** `src/arenas.ts` chooses from five prepainted scenes and a sixth, Evenfall, that opens once Arcade is beaten to its end. Online rooms and the Survival rotation use only the first five. The stage loads the selected panorama and mat together, and disposes of the previous textures after a successful switch.
- **Living scenery.** Beside each panorama lies a small map, `<arena>-life.webp`, that says what in it moves: red for air, green for water or leaves, blue for lamps in four kinds. `src/render/living.ts` reads it in the sky’s own shader, so clouds drift, water runs, boughs sway and windows go on and off without a second draw. `stage.stir` sends the ring of a heavy blow through the painting. `src/render/skyrail.ts` runs the train of Koi Express along a track measured in pixels of the painting, and the near end of that track passes behind the ring. `src/render/trimmings.ts` lists the lanterns, flags, streamers, torches and shards around each ring as plain numbers that `tests/arenas.test.mjs` can check. `src/render/trim.ts` draws them in one call and keeps a spring for each sixteenth of the ring, which a blow reaches at 24 metres a second. Whatever would stand between the camera and the fighters fades. So does a post right behind the face of somebody who is talking or has just won. None of this touches the simulation, and with **Camera effects** off it all holds still.
- **Touch.** `src/rumble.ts` turns the same events that drive the sound into pulses, one table for a phone’s motor and a controller’s two. A light pulse never cuts a heavier one short, and replays and demos stay still. **Settings → Vibration** shows only where the device has something to shake.
- **Last words.** `src/lastword.ts` holds two lines for every winner and rival. The winner’s health picks one, so a replay and both ends of an online match agree on it.

## Quality and measurement

In **Settings**, select **Auto** and enable **Show FPS**. The device line identifies the graphics API and the drawing buffer. Use **Performance test** from the title screen with the tab visible. The test always plays Kaia against Elara to keep runs comparable across versions. The regular demo follows the selected fighter. The game times actual animation frame callbacks during the fight. It excludes the introduction and reports mean FPS, the 95th percentile frame interval, frames over 20 ms and any change of drawing size. Lower frame intervals are better. A 60 Hz display gives each frame 16.7 ms. A warm device may have less headroom than a cold one.

Auto begins at a cap of 1.75× pixel density on touch hardware and 2.25× on desktop hardware. Detected software renderers start at the smallest level. A sustained slowdown lowers detail. Only combat can earn an increase, and a failed increase delays the next attempt. Fixed presets bypass that adaptation. **Ultra** requests antialiasing at graphics startup, so reload after changing to or from Ultra when comparing presets. See `src/render/quality.ts` for the exact pixel and density caps.

For comparison on a phone and a Mac, use the same mode and orientation across runs. Run the test twice, play a full match, then repeat the test. Write down the backend, resolution, average, 95th percentile and slow-frame count. Try Practice with diagonal jumps, a sweep, a sidestep, both signatures and the two air drills. Testing actual devices is necessary to measure thermal throttling, touch latency and display pacing.

## Automated checks

Install Chrome or Chromium or set `CHROME_PATH`. Browser scripts use Playwright on loopback or a local file with diagnostic software graphics flags scoped to a test process. The browser's GPU settings stay unchanged. Use a recent browser with hardware acceleration for normal play. The game needs one of the two graphics APIs.

```sh
npm run package
npm run check:input
npm run check:render
npm run check:release
npm run check:performance
npm run check:balance
npm run check:circuit
npm run check:worker
npm run check:online
```

- **Input** checks shared keys, simultaneous touches, both guards, stick jumps, dash, sidestep, air combos, pause, rotation and control bounds across the layout matrix. Use `DPR=3 node tools/touch-test.mjs gl` to repeat the controls check with a high-density screen.
- **Render** checks backend selection, camera framing, graphics warmup, Practice entry and first signature. `tools/residency.mjs` cycles through the six fighters and mirrors twice on each backend and checks texture counts, skinning and stable output. Use `#webgl` or `#webgpu` on the URL to exercise the corresponding path. The development-only `?rehearse` hook steps the simulation for camera and motion checks.
- **Release** opens the standalone HTML with networking disabled, serves the extracted site at a nested path, checks two simultaneous touches in landscape and portrait at 3× pixel density, tests independent rival selection, delayed downloads and the JavaScript decoder, follows a CPU match through two KOs, then checks a rematch and return to the title.
- **Performance** starts the player-facing test in the offline export and compares it with independent frame timings. For an old and new comparison, run `node tools/compare.mjs /path/to/previous/Vesper.html` on an idle machine. It opens fresh browsers in old, new, new, old order. Set `QUALITY=balanced` for a fixed-detail comparison. To measure ordinary Watch demo fights at a phone-sized viewport, run `W=852 H=393 DPR=3 node tools/compare.mjs roster`. For a desktop viewport run `W=1440 H=900 DPR=2 node tools/compare.mjs roster desktop`. Both use local software WebGL and measure one run per rivalry. The raw intervals are saved under `.temp/`.
- **Combat** runs 216 seeded matches covering all 36 pairings with `node tools/soak.mjs`. Inspect foot travel with `node tools/footwork.mjs` and joint speed with `HZ=120 node tools/continuity.mjs`. The controller tests simulate standard gamepads. For another browser engine, install Playwright WebKit with its system libraries and run `node tools/webkit.mjs file` and `node tools/webkit.mjs touch`.
- **Guard** tests in `npm test` cover ten seconds of corner pressure on both sides of all 36 pairings, correct and incorrect stances, signature breaks, and a 200 ms response to a repeated opener.
- **Balance** repeats four advancing attacks and the neutral second and heavy attacks over 200 seeds per fighter against each paired rival. Run `node tools/pressure.mjs all` for all 43,200 matches. It also throws each fighter’s longer strings on repeat against Rival, Veteran and Ace, with the signature at the end, and has each of them go round her three best strings with perfect timing and no defense. It fails if any single string, or any round of three against Veteran or Ace, wins half the time. **Circuit** checks 84 demonstrations, re-enters every move on a keyboard, exercises progression at desktop and touch sizes, and clears each signature challenge by touch. The Circuit flow forces only the end-of-round clock and remaining health to check retries and unlocks quickly. The separate release check lets the actual CPU play to the result.
- **Matchups** plays every fighter against every other from both seats with the same CPU on each side and prints the win rates. Run `node tools/matchups.mjs` before and after a balance change, and set `SRC=../old/src` to measure another checkout. At 1.0 every fighter wins between 46% and 54% overall at all four levels.
- **Demo fights** are stored as seeds in `reels` in `src/sim/exhibition.ts`. Any change to the combat rules or the CPU changes how they play out. Run `node tools/casting.mjs` to watch thousands of fights and print the best seeds for each fighter. Check a new seed with `npm test`, which holds every demo to the limits on joint speed.
- **Documentation.** `npm run docs` writes [Every move](Moves.md) from the rules themselves: it plays each string and ultimate in a real `Fight` and notes the damage. Run it after changing a strike. `tests/docs.test.mjs` fails if the page is out of date, or if a link, a heading or a picture in any of the documents leads nowhere.
- **Worker and online** cover packaged asset integrity, input replay, scoring, lobby matching and a dropped data channel. The optional full Worker runtime test is in [Online](Online.md).

## Rebuild the artwork

The base body and rig adapt VRoid Project’s CC0 HairSample_Female. See the [credits](../public/credits.txt). The SHA-256 of `.studio/hair-sample-female.vrm` is `d9ef39f04e54b3684d31a8db47efe4c2537b80f1bc15dedce3ae3d1d2acebda2`. Nine PNG inputs in `.studio/` supply faces, costume prints, the rooftop skyline and four additional landscapes. The static site excludes these raw sources.

Use Python 3.12 in a virtual environment with `python -m pip install -r tools/requirements.txt`, Chrome and DejaVu Sans. Run the steps in order in a working copy. They replace the generated models and artwork. The first two steps prepare temporary texture atlases and normals for the detail pass. The shipped models keep only the vertex attributes needed at runtime. `tools/relief.mjs` adds a three-byte normal and a sky openness value to each vertex, and running it again replaces them. `tools/headdress.mjs` gives each fighter's ceremony outfit its own crown and shoulders in the finished models. `tools/curls.mjs` winds Zuri's hair into curls and `tools/retouch.mjs` softens Tara's face. Both start from the sculpted models, so run each once. The detail step follows again. `tools/seat.mjs` then sets buckles and badges down on what they are sewn to, and the relief step follows once more. The last three paint in place: `tools/comb.mjs` holds the roots of long hair to the head, `tools/panel.mjs` sets the violet panel in Veyra's back, and `tools/hem.mjs` shades the edge of Elara's collar.

```sh
node tools/atlas.mjs
python tools/fighters.py
node tools/detail.mjs
node tools/portraits.mjs
node tools/district.mjs
node tools/horizons.mjs
node tools/decks.mjs
node tools/relief.mjs
node tools/headdress.mjs
node tools/curls.mjs
node tools/retouch.mjs
node tools/detail.mjs
node tools/seat.mjs
node tools/relief.mjs
node tools/comb.mjs
node tools/panel.mjs
node tools/hem.mjs
npm test
npm run package
```

The music and combat effects are included. See [Voices](Voices.md) for the voice and additional impact samples. To regenerate them separately run `python tools/score.py` before packaging. `python tools/themes.py` composes the other five arena themes. `python tools/evenfall.py` paints the sky and floor of Evenfall with numpy and Pillow. `tools/score.py` and `tools/themes.py` need only numpy and the `ffmpeg` command. `python tools/skyrail.py` takes the train out of the Koi Express painting and puts it on its own sheet, `python tools/living.py` draws the maps of what moves in each panorama, and `node tools/trimmings.mjs` paints what hangs around the rings. To capture new menu and practice stills use `node tools/preview.mjs` and `node tools/preview.mjs touch`.

## Exhibition film

Start with an unused `.temp/reel` directory. The capture script renders each frame of the actual demonstration and records combat cues. The encoder mixes these cues and the music at the corresponding simulation times. The movie's 60 fps cadence comes from offline encoding. Use the in-game test to measure interactive performance.

```sh
W=1920 ARENA=neon LOCATION=.temp/reel node tools/takes.mjs reel
python tools/movie.py
npm run package
```

For the two new rivalries use fresh capture directories. This makes a separate movie with both soundtracks in sequence.

```sh
W=1920 H=1080 LOCATION=.temp/finalMovie0 HERO=rumi ARENA=neon END=1292 node tools/takes.mjs reel
W=1920 H=1080 LOCATION=.temp/finalMovie1 HERO=veyra ARENA=shrine END=1306 node tools/takes.mjs reel
python tools/movie.py release/Vesper-Challengers.mp4 --takes .temp/finalMovie0 .temp/finalMovie1
npm run package
```

Packaging includes any movies present in the checksum list. The browser game and the source ZIP omit the movies.
