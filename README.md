# Vesper · Aftershock

[![The six fighters of Vesper in front of the sunset over Midnight District](docs/Cover.jpg)](https://vesper-aftershock.gaurav-upreti.chatgpt.site/)

**A 3D fighting game that runs in a browser tab.** Six fighters, six martial arts, six arenas and one long night, on a laptop or a phone. Play alone, side by side or online. There is nothing to install.

**[Play Vesper online](https://vesper-aftershock.gaurav-upreti.chatgpt.site/)** · [Watch the trailer](#trailer) · **[The game in one file](release/Vesper.html)** · [The game, explained](docs/Game.md) · [How it was made](docs/Making.md) · [All documentation](#documentation) · [Build and test](#build) · [Contributing](CONTRIBUTING.md)

[![CI](https://github.com/G-aUr-aV/Vesper/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/G-aUr-aV/Vesper/actions/workflows/ci.yml)

Kaia still has the receipt from her last bet with Elara. Rumi wants Zuri to play one more song. Veyra has one empty page in her book of a thousand techniques, and Tara has put a price on it. All of it gets settled on the same rooftop, and something has been following them there.

## Trailer

https://github.com/user-attachments/assets/640eeea6-de1d-463b-9cdf-1451688cc00f

[Download the original trailer in 1080p](https://raw.githubusercontent.com/G-aUr-aV/Vesper/main/docs/Trailer.mp4) · 57 seconds · 37 MB

![Six ultimates, one frame each](docs/Ultimates.jpg)

## What's in it

- **Six real schools.** Kickboxing, taekwondo, peek-a-boo boxing, capoeira, baguazhang and kalaripayattu. Each fighter has her own stance, strikes, throw, rush, signature and ultimate, and a trait that changes how you play her.
- **Fighting with depth.** High, mid and low, throws and escapes, parries, perfect guards, sidesteps, air juggles, counter-hits that crumple, a ring edge that bounces, and a meter you can spend four ways.
- **Hits that land.** The struck fighter folds around the blow, the camera drops for the heavy ones, and each ultimate plays as a short film in its fighter's own colors.
- **Rivals worth beating.** Rookie gives a new player room to learn. Rival and Veteran close the gap a step at a time. Ace guards, punishes and remembers what you did last round.
- **A story to clear.** Arcade runs five stops with a scene around every fight, and somebody waiting after the last one. Survival carries your health from fight to fight.
- **Every match is saved.** Open a replay, walk around your best hit in slow motion, take its picture or film it.
- **Alive behind you.** Clouds drift, a train passes, rain falls on the platform, and a heavy blow shakes the lanterns.
- **Runs on a phone.** Touch controls built for two thumbs, upright or sideways, and a picture that adjusts itself to hold its frame rate.

![A few frames of an ordinary exchange](docs/Exchange.jpg)

## Play

[Play in your browser](https://vesper-aftershock.gaurav-upreti.chatgpt.site/) on desktop or mobile. Turn your phone sideways for a wider view.

For offline play, open `release/Vesper.html` in a recent desktop browser. Everything is inside that file, including all six fighters, music, fonts and credits.

New here? **Learn to fight** is a guided first fight. Nine short steps take you from walking in to your ultimate, with a partner who sets each one up.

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
| Ultimate, at full meter  | Space + L | 6 + 3         | LT + RB             | Guard + Arts        |

The touch examples use Kaia's labels. **How to play** shows the selected fighter's own buttons and moves. Escape or P pauses, and Enter skips an introduction. [The game, explained](docs/Game.md) has the rules in plain words, and the [Player's guide](docs/Guide.md) covers defense, the meter, traits, combos, signatures and replays.

### Modes

- **Fight** is best of three against Rookie, Rival, Veteran or Ace. The result shows both fighters' damage, accuracy, best combo and defense, and grades your win from D to S. The winner gets the last word, and it depends on who she just beat.
- **Arcade** is the long night itself. Fight from Solstice Bay through Cloudbreak, Koi Express and Moon Gate to Midnight District. One round decides the first two stops, then it's best of three. Every pairing has its own lines. Beat what waits after the roof to see your ending, and to open a new opponent and a new arena. **Survival** restores 480 HP per win, and a loss ends your streak.
- **Practice** starts in range with a full meter. Select **Lab** to watch any of 14 challenges per fighter at half speed, then **Try this combo**. Inspect damage, frame data and input history, and tap the opponent to cycle through standing, high guard, low guard and sparring.
- **Local duel** supports two players on one device. One connected gamepad controls P2. With two, the first controls P1 and the second controls P2.
- **Online** offers private rooms with a six-character code, ranked matchmaking and standings. Ranked play defaults to Relay. Private rooms try Direct first, which can reveal your IP address to your opponent. Choose Relay for privacy. [How online play works](docs/Online.md). The offline file shows **Outfits** in place of **Online**.
- **Watch demo** plays your fighter's rivalry, ultimates included. Select **Fight** at any time to start a match of your own.
- **Outfits & colors** lets you try on either cut, headgear and four colors. Clear Arcade or earn 240 XP for the Ceremony coat. Progress stays in this browser.

![Arcade, practice, outfits and the title screen](docs/Screens.jpg)

On a phone with Vesper on a website, choose **Add to Home Screen** in the browser's menu to play without the browser around it.

![Vesper on an upright phone and on a sideways one, with the stick and the buttons under each thumb](docs/Phone.jpg)

## Documentation

| Read this                                           | If you want to know                                                                    |
| --------------------------------------------------- | -------------------------------------------------------------------------------------- |
| [The game, explained](docs/Game.md)                 | What Vesper is, who the fighters are, the rules, how to play, every mode and the story |
| [Player's guide](docs/Guide.md)                     | How to fight well: turns, the meter, traits, escapes, combos and replays               |
| [Every move](docs/Moves.md)                         | Each fighter's strings and strikes, with keys, damage, reach and timing                |
| [How Vesper was made](docs/Making.md)               | The ideas, what's new in it, how it is built and balanced, and what didn't work        |
| [Online play](docs/Online.md)                       | Rooms, ranked matches, running your own server and playing on a hotspot                |
| [Development](docs/Development.md)                  | How the code is laid out, the checks, and rebuilding the art                           |
| [Artwork](docs/Art.md) and [voices](docs/Voices.md) | The briefs behind the paintings, and how the voices were made                          |

## Graphics

Start with **Settings → Graphics → Auto**. The game tries hardware WebGPU first. WebGL 2 supports browsers without WebGPU and is the first choice for a software-only adapter. Enable **Show FPS** to see the active renderer and drawing resolution. Append `#webgl` or `#webgpu` to the URL to test a specific path.

- **Auto** adjusts drawing resolution, mesh detail and the number of particles while keeping the simulation at 60 ticks per second.
- **The skyline moves.** Clouds drift, water runs, windows go on and off, and a train passes behind Koi Express. Each place has its own quiet sound under the music.
- **Light** comes from the sky you see: the sun or moon on one side and the city, the snow or the sea on the other. Blows light the bodies around them for a few frames. Most of the work is baked into the fighters ahead of time, so a phone gets the same light as a desktop.
- **The picture is developed like film.** Each arena has its own colors for shadow and sun, bright things bleed a little light, and the skyline sits softly out of focus behind the two of them.
- **From Balanced up**, the floor reflects the fighters and the air moves: drizzle over Koi Express, petals at Moon Gate, snow on Cloudbreak. Speed keeps the light and the marks under their feet and leaves out the rest.
- **Speed** uses the smallest drawing buffer. **Balanced** uses a fixed detail level and up to 1.75× pixel density. **Ultra** uses the full geometry with a budget of up to 8.36 million pixels. Edges are multisampled on Ultra and on desktops with WebGPU. Everywhere else from Balanced up, the last pass smooths them.
- Every arena answers a heavy hit. A ring runs out through the sky and the water, and the lanterns, flags, streamers and torches around the ring swing as it reaches them.
- Turn off **Camera effects** to reduce shake, transitions, weather and particles, and to hold the scenery still.

### Measure on this device

Choose **Settings → Performance test** from the title screen. Keep the game visible through the short fight. Compare the average, 95th percentile and frames over 20 ms. A 60 Hz display gives each frame about 16.7 ms. A high average can conceal a few stutters. Repeat with the phone warm, then play a full match with the on-screen controls. All measurements stay on this device. [See an example report](docs/FPS.jpg).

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

See [verification and asset notes](docs/Development.md) for browser checks, the art pipeline and film capture, [original artwork](docs/Art.md), [audio notes](docs/Voices.md) and [third-party notices](public/credits.txt).

### Put it on a page

Upload everything in `dist/`, or unpack `release/Vesper-Sites.zip`, to any static host that serves HTTPS. To give a shared link its picture, say where the page will live when you build it:

```sh
VESPER_URL=https://example.com/vesper npm run build
```

## About the art

Everyone and everything in Vesper was made for it: the six fighters and their rival, their costumes, the arenas, the emblems and the story.

## License

Vesper is available under the [MIT License](LICENSE). The VRoid base model, Three.js and fonts retain their [third-party licenses and notices](public/credits.txt).
