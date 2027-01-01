# Vesper · Aftershock

**[Offline game](release/Vesper.html)** · [Controls](#play) · [Build and test](#build) · [Contributing](CONTRIBUTING.md)

[![CI](https://github.com/G-aUr-aV/Vesper/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/G-aUr-aV/Vesper/actions/workflows/ci.yml)

![Rumi, Zuri, Veyra and Tara entering the ring in Vesper](docs/Challengers.jpg)

**Aftershock 0.9** gives the fight somebody to care about. Six fighters blink, grit their teeth, wince, grin and go out cold. Arcade tells their story, with a scene around every fight and somebody waiting after the last one. New players learn by fighting a partner who sets up each step. Every match is saved, so you can walk around your best hit in slow motion and film it. And the [arenas](docs/Arenas.jpg) are alive: clouds drift, a train passes behind you, and a heavy blow shakes the lanterns. The fighting underneath is the one from 0.8, with the same balance. Play with a keyboard, controller or touch, alone, side by side or online.

Three rivalries end on the same rooftop. Kaia still has the receipt from her last bet with Elara. Rumi wants Zuri to play one more song. Veyra has one empty page in her book of a thousand techniques, and Tara has put a price on it.

## Play

Open `release/Vesper.html` in a recent desktop browser. Everything is inside that file, including all six fighters, music, fonts and credits. On phones, use the [web build](#build) over HTTPS. Turn sideways for a wider view. The [online lobby](docs/Online.md) requires the server build.

- New here? **Learn to fight** is a guided first fight. Nine short steps take you from walking in to your signature, with a partner who sets each one up and time that slows when it matters. Finish with one relaxed round. In real matches, a line of advice appears when a fight shows something is missing, and goes away for good once you have done it twice. Turn it off with **Fight hints** in Settings.
- Choose your fighter from the portraits. Use **VS** to choose your opponent for Fight, Practice or Local duel. Pick the same fighter twice for a mirror match. P2 wears a contrasting color.
- Select the fighter’s **name** to read her story, drag to orbit or watch her signature in slow motion. **Train art** puts you straight into a timing drill. The action slows for a moment. Tap **Arts** or press **L** while the cue is gold. You have to beat the incoming move or guard to clear the drill.
- **Watch demo** plays your fighter’s rivalry through the combat simulation. Both fighters use their ultimates. Select **Fight** at any time to take on the CPU.
- **Fight** is first to two rounds. Choose Rookie, Rival or Ace. Each round lasts 60 seconds on the combat clock. Ties replay. The result shows both fighters’ damage, accuracy, best combo and defense, and grades your win from D to S. Your best grade with each fighter stays under **Medals**. The winner gets the last word, and it depends on who she just beat.
- **Practice** starts in range with a full meter. Select **Lab** to watch any of 14 challenges per fighter at half speed. **Try this combo** puts you in control. Inspect the last hit, total damage, frame data and input history. Tap the opponent to cycle through standing, high guard, low guard and sparring.
- **Arcade** opens the Circuit and tells a story. Fight all five opponents from Solstice Bay through Cloudbreak, Koi Express and Moon Gate to Midnight District. Short scenes play before and after each fight, and every pairing has its own lines. Tap to read on, or press **Skip**. Something follows you from stop to stop, and it waits after the roof. Beat it to see your ending, and to open a new opponent and a new arena for Fight, Practice and Local duel. **Survival** carries your health and meter between fights, restoring 190 HP per win. A loss ends your streak. Return with the same fighter to resume between bouts.
- **Replays** keeps your last twelve fights. Open one from the result screen or from **Arcade → Replays**, then stop it, slow it down and walk around it. [See below](#watch-it-again).
- **Outfits & colors** lets you try on either cut, headgear and four colors. Clear Arcade or earn 240 XP for the Ceremony coat. A first win or three completed drills unlocks the accessories. View your nine medals under **Arcade → Medals**. Progress stays in this browser.
- **Online** lets each player bring their own fighter. It offers a six-character private room code, ranked matchmaking and standings. In a private playtest both devices need access to the same Site and separate browser storage. Private rooms try Direct first and automatically fall back to Relay. Tap **Fight again** on both devices to continue. The host can change arenas. **Recent fights** shows connection changes and performance for this browser. Ranked matches default to Relay. Direct may reveal your IP address to your opponent.
- **Local duel** supports two players on one device. One connected gamepad controls P2. With two, the first controls P1 and the second controls P2. For shared keys, see the table below.

| Action                   | Keyboard  | Second player | Standard controller | Touch               |
| ------------------------ | --------- | ------------- | ------------------- | ------------------- |
| Move left or right       | A / D     | ← / →         | Left stick or D-pad | Stick left or right |
| Sidestep                 | W / S     | ↑ / ↓         | Down / LB           | Stick down          |
| Dash                     | Shift     | 7             | RT                  | Dash                |
| Jump                     | E or O    | 8             | Stick or D-pad up   | Stick up            |
| Guard high and mid       | Space     | 6             | LT                  | Guard               |
| Guard low and duck highs | S + Space | ↓ + 6         | Down + LT           | Stick down + Guard  |
| First / second strike    | J / K     | 1 / 2         | X / Y               | Jab / Cross         |
| Low / heavy attack       | U / I     | 4 / 5         | A / B               | Low / Kick          |
| Signature                | L         | 3             | RB                  | Arts                |

The touch examples use Kaia’s labels. **J / K / U / I** always occupy the same four positions. Rumi has Jab / Cross / Low / Heavy, Zuri has Slap / Rush / Low / Spin, Veyra has Cut / Palm / Low / Heel and Tara has Paw / Elbow / Low / Heel. **How to play** shows the selected fighter’s buttons and moves.

Push the joystick diagonally up to jump toward or away from your opponent. Lower it before your next jump. Holding it up through a landing gives one jump. Double-tap left or right to dash. Enter skips a round introduction. An opening dash, jump or attack also starts the round and performs the move. Escape or P pauses, and R resets Practice. A standard controller uses Xbox button positions. A keyboard may limit how many keys register at once.

A phone buzzes and a controller rumbles as blows land, longer for the heavy ones, where the browser allows it. In a Local duel each controller feels its own side. **Settings → Vibration** turns it off.

## Taking your turn

Hold **Guard** for high and mid attacks, including Zuri’s Cabeçada. Hold **Down + Guard** for a low. If a hit slips through, **Block low** or **Stand guard** tells you which defense would have worked. Pressing Guard clears older queued attacks. A move you already started still has to finish.

If your opponent quickly repeats a grounded opener, block it at the right height. **Opening** means their string stopped. Release Guard and press your first strike (**J** on keyboard) to hit back up close. At long range, use the time to reposition. Mixing buttons, taking a hit or pausing for more than a second resets the pattern.

**Guard pressure.** Ordinary strikes cannot break a correct guard. Heavy attacks fill the line under your health faster, while each quick repeat of the same opener adds less pressure. After two thirds of a second without a block, the line drains even if you keep guarding. Release Guard to recover faster.

When the line turns **red**, a blocked full-meter signature can break your guard. Tara’s **Citadel** can do this at any pressure level. A perfect guard or parry stops the break and the 25 points of signature chip damage. To open up a defensive opponent, use a low or a throw against standing guard, then switch to a mid when they crouch.

## Spend half a bar

The meter under your name has a mark at the halfway point. From there you can hold on for your signature or spend it early.

- **Surge:** dash in as your strike lands. It cancels the strike, carries you back into range and gives you time for a second string. It also works when the strike is blocked, which keeps the pressure on without opening the guard.
- **Break:** press Guard + Dash while you are being hit. The shock ends the combo and pushes your rival away. It deals no damage, and a rival who waits and guards it gets a free hit.

A few situations also pay off without any meter.

- **Crumple:** catch a rival in the middle of an attack with one of the heavier strikes and they fold to their knees. Walk in and take a full combo.
- **Ring light:** a heavy blow near the edge throws a rival into the light fence and leaves them stunned. Each combo can use the fence once.
- **Rush strike:** dash toward your rival and press the heavy attack. Every school has its own way to cross open space.

- **Hard fall:** a signature, a rush finish or a throw finish leaves a rival flat on the floor for a third of a second longer. Use it to choose where the next exchange starts.

The hit counter shows only hits that your rival could not have escaped. Longer combos pay less per hit, and a signature at the end keeps most of its damage.

## Six ways to win

| Fighter   | Rush strike  | Trait                                                                                                                                         |
| --------- | ------------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| **Kaia**  | Flashpoint   | **Redshift.** Each clean hit stokes an ember, up to three. Embers add power and pace. Getting hit puts them out.                              |
| **Elara** | Icebreaker   | **Afterglow.** A kick that lands at the very end of its reach hits much harder. Keep her opponents at a distance.                             |
| **Rumi**  | Dempsey roll | **Sugar step.** Her dash slips high attacks, and the punch that follows hits harder.                                                          |
| **Zuri**  | Meia lua     | **Ginga.** Make a rival miss and her next strike lands as a counter-hit.                                                                      |
| **Veyra** | Ink spiral   | **Petals.** Perfect guards and parries store up to three petals. The next clean hit spends them for damage and drains the rival’s meter.      |
| **Tara**  | Gate ram     | **Bastion.** Her heavy strikes walk through one high or mid blow, then need time to recover. Lows, throws and signatures go straight through. |

## Advanced techniques

| Try                | Input                                                                                                 |
| ------------------ | ----------------------------------------------------------------------------------------------------- |
| Rush strike        | Dash toward the opponent and tap Kick                                                                 |
| Surge              | At half a meter, dash in as your strike lands                                                         |
| Break              | At half a meter, Guard + Dash while you are being hit                                                 |
| Retreating attack  | Hold away and tap Jab, Low or Kick                                                                    |
| Launcher           | Hold toward the opponent and tap Cross                                                                |
| Advancing strike   | Hold toward the opponent and tap Kick                                                                 |
| Throw              | Guard + Jab at close range. Jab within 12 frames to escape.                                           |
| Parry              | Guard + Cross just before impact. Hold down against a low.                                            |
| Evasive roll       | Guard + Dash. After a knockdown, tap Dash to roll or hold Guard to stand earlier.                     |
| Perfect guard      | Start guarding within four ticks of contact. A perfect guard relieves pressure and stops chip damage. |
| Cinematic ultimate | At full meter, land a grounded Guard + Arts attack. Arts alone performs your signature.               |

On a phone, you can slide a single thumb from Guard and release on Jab or Cross. Try a backdash to draw out a slow kick, then close the gap before your opponent recovers. Ace remembers repeated attacks between rounds.

![Elara lands Lunar Eclipse on the Koi Express platform](docs/Eclipse.jpg)

## Somebody is waiting

![Rumi tells Kaia to come and hit her glove, in a scene before their Arcade fight](docs/Story.jpg)

Arcade gives every fighter five rivals, each with something to say to her and nobody else. A star follows her from stop to stop. Win on the roof and it comes down.

## Watch it again

![A replay slowed to an eighth of its speed on Kaia’s roundhouse at Moon Gate, with the whole fight marked on the strip below](docs/Replay.jpg)

Every fight you finish is saved as the buttons both sides pressed, so a whole match takes about 2 KB and plays back with the real fighters. Star one to keep it after newer fights push the rest off the shelf. Replays stay in this browser.

| In a replay           | Keyboard and mouse | Touch                    |
| --------------------- | ------------------ | ------------------------ |
| Play or pause         | Space or click     | Tap to pause, then again |
| One second / frame    | ← → / , .          | Drag the strip / buttons |
| Previous, next moment | ↓ / ↑              | Buttons                  |
| Walk around           | Drag or W A S D    | Drag                     |
| Move closer           | Wheel or Q / E     | Pinch                    |
| Speed, 1× to ⅛        | 1 to 4             | Buttons                  |
| Highlights            | H                  | Button                   |
| Take a picture        | C                  | Button                   |
| Film it               | V                  | Button                   |
| Reset the camera      | R                  | Button                   |

The strip shows both health lines, with a mark at every counter, long combo, signature and knockout. **Highlights** cuts the best of them together from new angles and slows down for the blow. **Picture** draws the moment again at up to 3840 pixels across. **Film** records what you see and hear, in browsers that can record a canvas, and you choose where to save or share it. On a controller the right stick moves the camera and the triggers zoom.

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

![Heartbreaker, Sunwheel, Glass reversal and Citadel in motion](docs/Signatures.jpg)

| Fighter and stance           | First string        | Full-meter signature                                                                             | Six-hit finish              |
| ---------------------------- | ------------------- | ------------------------------------------------------------------------------------------------ | --------------------------- |
| **Rumi** · Peek-a-boo boxing | Spring load · J U K | **Heartbreaker** slips a high punch or grab on the way in.                                       | Punch drunk · U K J I K L   |
| **Zuri** · Capoeira          | Skyline · J U I     | **Sunwheel** vaults a low sweep and follows a sidestep.                                          | Heliotrope · U I J U I L    |
| **Veyra** · Baguazhang       | Still water · K I J | **Glass reversal** catches high and mid strikes. Low attacks, throws and signatures get through. | Looking glass · I J K U K L |
| **Tara** · Kalaripayattu     | Twin claws · J J I  | **Citadel** shatters a held guard. A well-timed perfect guard still works.                       | Monsoon · K U K J I L       |

Try **Space + L** at full meter on the ground. A clean hit starts Sugar Crash for Rumi, Solar Spiral for Zuri, Black Iris for Veyra or Temple Quake for Tara.

Press the next button as the previous hit lands. A miss breaks the string. Block high to catch mid attacks, then shift into low guard to avoid a high punch or stop a sweep.

## Graphics

Start with **Settings → Graphics → Auto**. The game tries hardware WebGPU first. WebGL 2 supports browsers without WebGPU and is the first choice for a software-only adapter. Enable **Show FPS** to see the active renderer and drawing resolution. Append `#webgl` or `#webgpu` to the URL to test a specific path.

- **Auto** adjusts drawing resolution, mesh detail and the number of particles while keeping the simulation at 60 ticks per second.
- **The skyline moves.** Clouds drift, water runs, windows go on and off, and a train passes behind Koi Express. Each place has its own quiet sound under the music.
- **Light** comes from the sky you see: the sun or moon on one side and the city, the snow or the sea on the other. Blows light the bodies around them for a few frames. Most of the work is baked into the fighters ahead of time, so a phone gets the same light as a desktop.
- **From Balanced up**, the floor reflects the fighters and the air moves: drizzle over Koi Express, petals at Moon Gate, snow on Cloudbreak. Speed keeps the light and the marks under their feet and leaves out the rest.
- **Speed** uses the smallest drawing buffer. **Balanced** uses a fixed detail level and up to 1.75× pixel density. **Ultra** uses the full geometry with a budget of up to 8.36 million pixels. Select Ultra before reloading if you want the browser to request multisampling at startup.
- Every arena answers a heavy hit. A ring runs out through the sky and the water, and the lanterns, flags, streamers and torches around the ring swing as it reaches them.
- Turn off **Camera effects** to reduce shake, transitions, weather and particles, and to hold the scenery still.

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

| Output                                    | Use                                                                          |
| ----------------------------------------- | ---------------------------------------------------------------------------- |
| `dist/index.html` with its sibling assets | Static hosting at a root or subpath                                          |
| `release/Vesper.html`                     | Self-contained desktop file                                                  |
| `release/Vesper-Sites.zip`                | The contents of `dist/` with `index.html` at the archive root                |
| `release/Vesper-Worker.zip`               | Game, online match server and ordered D1 migrations, without a Site identity |
| `release/Vesper-Exhibition.mp4`           | Optional 1080p recording rendered by the film tools                          |
| `release/Vesper-Challengers.mp4`          | Optional double feature with the four new fighters                           |
| `release/Vesper-Source.zip`               | Editable project, tests, tools and art inputs when present                   |
| `release/SHA256SUMS`                      | Integrity checks for the exported files and optional recordings              |

For matchmaking, package the Worker with a D1 binding named `DB` and all pending migrations in `drizzle/`. See [Online play and deployment](docs/Online.md). The static ZIP and standalone HTML include solo play and same-device duels. They can run without a backend.

See [verification and asset notes](docs/Development.md) for browser checks, the art pipeline and film capture. View [Kaia](docs/Title.jpg) and [Elara](docs/Second.jpg), the [landscape controls](docs/PhonePractice.jpg), [portrait controls](docs/Starfall.jpg), [a fight in nine frames](docs/Framing.jpg), [original artwork](docs/Art.md), [audio notes](docs/Voices.md) and [third-party notices](public/credits.txt).

## License

Vesper is available under the [MIT License](LICENSE). The VRoid base model, Three.js and fonts retain their [third-party licenses and notices](public/credits.txt).
