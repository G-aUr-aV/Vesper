# Vesper · Aftershock

**[Offline game](release/Vesper.html)** · [Controls](#play) · [Build and test](#build) · [Contributing](CONTRIBUTING.md)

[![CI](https://github.com/G-aUr-aV/Vesper/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/G-aUr-aV/Vesper/actions/workflows/ci.yml)

![Kaia lands a roundhouse during the in-engine exhibition](docs/Roundhouse.jpg)

For five years, Kaia and Elara sparred on a rooftop in Tokyo. The loser bought noodles. Elara returns from three years on the circuit with a silver medal. Kaia still has the receipt.

**Aftershock 0.4** is a 3D fighting game for keyboard, controller and touch. Kaia closes the distance with short punches and driving knees. Elara controls space with high kicks and spinning counters. Take their rivalry through [five arenas](docs/Arenas.jpg), learn both styles in the [training lab](docs/Lab.jpg) or fight another player.

## Play

Open `release/Vesper.html` in a recent desktop browser. Everything is inside that file, including the two fighters, music, fonts and credits. On phones, use the [web build](#build) over HTTPS. Turn sideways for a wider view. The [online lobby](docs/Online.md) requires the server build.

- **Watch demo** plays a 24-second fight through the real combat simulation, including both ultimates. Select **Fight** during playback to take on the CPU with your selected fighter.
- Select **Kaia** or **Elara** with the portraits. Select the fighter’s **name** to read her story, drag to orbit and play her signature at half speed.
- **Fight** is first to two rounds. Choose Rookie, Rival or Ace. Each round lasts 60 seconds on the combat clock. Ties replay.
- **Practice** starts in range with a full meter. Select **Lab** to watch any of 11 challenges per fighter at half speed. **Try this combo** puts you in control. Inspect the last hit, total damage, frame data and input history. Tap the opponent to cycle through standing, high guard, low guard and sparring.
- **Arcade** opens the Circuit. Fight from Solstice Bay through Cloudbreak, Koi Express and Moon Gate to Midnight District. **Survival** carries your health and meter between fights, restoring 190 HP per win. A loss ends your streak. Return with the same fighter to resume between bouts.
- **Outfits & colors** lets you try on either cut, headgear and four colors. Clear Arcade or earn 240 XP for the Ceremony coat. A first win or three completed drills unlocks the accessories. View your seven medals under **Arcade → Medals**. Progress stays in this browser.
- **Online** offers a six-character private room code, ranked matchmaking and standings. In a private playtest both devices need access to the same Site and separate browser storage. Relay is the default. Direct is optional for trusted opponents.
- **Local duel** supports two players on one device. One connected gamepad controls P2. With two, the first controls P1 and the second controls P2. For shared keys, see the table below.

| Action                   | Keyboard  | Second player | Standard controller | Touch               |
| ------------------------ | --------- | ------------- | ------------------- | ------------------- |
| Move left or right       | A / D     | ← / →         | Left stick or D-pad | Stick left or right |
| Sidestep                 | W / S     | ↑ / ↓         | Down / LB           | Stick down          |
| Dash                     | Shift     | 7             | RT                  | Dash                |
| Jump                     | E or O    | 8             | Stick or D-pad up   | Stick up            |
| Guard high and mid       | Space     | 6             | LT                  | Guard               |
| Guard low and duck highs | S + Space | ↓ + 6         | Down + LT           | Stick down + Guard  |
| Jab / cross              | J / K     | 1 / 2         | X / Y               | Jab / Cross         |
| Low kick / power kick    | U / I     | 4 / 5         | A / B               | Low / Kick          |
| Signature                | L         | 3             | RB                  | Arts                |

Push the joystick diagonally up to jump toward or away from your opponent. Lower it before your next jump. Holding it up through a landing gives one jump. Double-tap left or right to dash. Enter skips a round introduction. An opening dash, jump or attack also starts the round and performs the move. Escape or P pauses, and R resets Practice. A standard controller uses Xbox button positions. A keyboard may limit how many keys register at once.

## Advanced techniques

| Try                             | Input                                                                                                    |
| ------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Check hook, sweep or teep       | Hold away and tap Jab, Low or Kick                                                                       |
| Rising fist or Sky arc          | Hold toward the opponent and tap Cross                                                                   |
| Kaia’s knee or Elara’s axe kick | Hold toward the opponent and tap Kick                                                                    |
| Throw                           | Guard + Jab at close range. Jab within 12 frames to escape.                                              |
| Parry                           | Guard + Cross just before impact. Hold down against a low.                                               |
| Evasive roll                    | Guard + Dash. After a knockdown, tap Dash to roll or hold Guard to stand earlier.                        |
| Perfect guard                   | Start guarding within four ticks of contact. Holding guard through repeated strikes risks a guard break. |
| Scarlet Rush or Lunar Eclipse   | At full meter, land a grounded Guard + Arts attack. Arts alone performs your signature.                  |

On a phone, you can slide a single thumb from Guard and release on Jab or Cross. Try a backdash to draw out a slow kick, then close the gap before your opponent recovers. Ace remembers repeated attacks between rounds.

![Elara lands Lunar Eclipse on the Koi Express platform](docs/Eclipse.jpg)

## Try an air combo

![Kaia lands Tiger Knee in a phone-sized Practice session](docs/TigerKnee.jpg)

1. Start **Practice** with Kaia. Tap the combo name once for **Tiger Knee**. Push the joystick up, then tap **Kick** with your other thumb. On a keyboard, press **E** then **I**. Elara uses the same inputs for **Starfall**. Either punch button gives a hammer fist in the air.
2. Reset with the circular arrow or **R**. Tap the combo name again for **Air juggle**. Hold the stick toward the opponent and tap **Cross**. Tap **Jab** as the opponent rises. On a keyboard use **D + K**, then **J**. The move strip lights up when the hits connect.
3. For a harder follow-up, jump from the launcher and kick in the air. A blocked launcher leaves you on the ground. An early jump can clear a sweep, but your opponent can still knock you out of the air.

## Learn a string

![Kaia in the 3D fighter viewer](docs/Kaia.jpg)

**Kaia** fights close with a kickboxer’s guard. Tap **J → J → K** to land Ignition. For Overdrive, connect **J → K → I → L** with a full meter. Redline can beat a low guard. Supernova is **J → J → I → J → K → L**.

![Elara demonstrating Moonfall](docs/Moonfall.jpg)

**Elara** uses a wider taekwondo stance. Tap **J → U → I** for Blue Hour. Try **U → I → I → L** for Eclipse. Moonfall tracks a sidestep but can be ducked. Blue Nova is **J → I → J → K → I → L**.

Press the next button as the previous hit lands. A miss breaks the string. Block high to catch mid attacks, then shift into low guard to avoid a high punch or stop a sweep.

## Graphics

Start with **Settings → Graphics → Auto**. The game tries hardware WebGPU first. WebGL 2 supports browsers without WebGPU and is the first choice for a software-only adapter. Enable **Show FPS** to see the active renderer and drawing resolution. Append `#webgl` or `#webgpu` to the URL to test a specific path.

- **Auto** adjusts drawing resolution, mesh detail and the number of particles while keeping the simulation at 60 ticks per second. The painted skyline pans with the camera. All settings use prepainted colors and omit live lights and reflections.
- **Speed** uses the smallest drawing buffer. **Balanced** uses a fixed detail level and up to 1.75× pixel density. **Ultra** uses the full geometry with a budget of up to 8.36 million pixels. Select Ultra before reloading if you want the browser to request multisampling at startup.
- Turn off **Camera effects** to reduce shake, transitions and particles.

### Measure on this device

Choose **Settings → Run FPS test** from the title screen. Keep the game visible through the short fight. Compare the average, 95th percentile and frames over 20 ms. A 60 Hz display gives each frame about 16.7 ms. A high average can conceal a few stutters. Repeat with the phone warm, then play a full match with the on-screen controls. All measurements stay on this device. [See an example report](docs/FPS.jpg).

## Build

Use Node.js 24, npm and the system `zip` and `unzip` utilities. The game assets are included. Editing combat, controls or UI needs no Python environment.

```sh
npm ci
npm test
npm run dev
```

See [Development and verification](docs/Development.md) to rebuild the original art, run browser checks or record the demo. For a release, run `npm run package` and then `npm run preview` to exercise the static build on loopback.

| Output                                    | Use                                                                         |
| ----------------------------------------- | --------------------------------------------------------------------------- |
| `dist/index.html` with its sibling assets | Static hosting at a root or subpath                                         |
| `release/Vesper.html`                     | Self-contained desktop file                                                 |
| `release/Vesper-Sites.zip`                | The contents of `dist/` with `index.html` at the archive root               |
| `release/Vesper-Worker.zip`               | Game, online match server and ordered D1 migration, without a Site identity |
| `release/Vesper-Exhibition.mp4`           | Optional 1080p recording rendered by the film tools                         |
| `release/Vesper-Source.zip`               | Editable project, tests, tools and art inputs when present                  |
| `release/SHA256SUMS`                      | Integrity checks for the exported files and the exhibition movie if present |

For matchmaking, package the Worker with a D1 binding named `DB` and the migration in `drizzle/`. See [Online play and deployment](docs/Online.md). The static ZIP and standalone HTML include solo play and same-device duels. They can run without a backend.

See [verification and asset notes](docs/Development.md) for browser checks, the art pipeline and film capture. View [Kaia](docs/Title.jpg) and [Elara](docs/Second.jpg), the [landscape controls](docs/PhonePractice.jpg), [portrait controls](docs/Starfall.jpg), [a fight in nine frames](docs/Framing.jpg), [original artwork](docs/Art.md), [audio notes](docs/Voices.md) and [third-party notices](public/credits.txt).

## License

Vesper is available under the [MIT License](LICENSE). The VRoid base model, Three.js and fonts retain their [third-party licenses and notices](public/credits.txt).
