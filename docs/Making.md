# How Vesper was made

What the game set out to be, how it is put together, which ideas in it are new, and what went wrong on the way. For commands and file names, go to [Development](Development.md). For the game itself, start with [The game, explained](Game.md).

- [The idea](#the-idea)
- [Five rules it follows](#five-rules-it-follows)
- [What's new in it](#whats-new-in-it)
- [How a fight works under the hood](#how-a-fight-works-under-the-hood)
- [Designing six fighters](#designing-six-fighters)
- [Making it look like this](#making-it-look-like-this)
- [Making it sound like this](#making-it-sound-like-this)
- [Making the computer fair](#making-the-computer-fair)
- [Balancing by playing it thousands of times](#balancing-by-playing-it-thousands-of-times)
- [Making it run on a phone](#making-it-run-on-a-phone)
- [What didn't work](#what-didnt-work)
- [What it can't do yet](#what-it-cant-do-yet)
- [Made with](#made-with)

## The idea

Could a browser tab hold a fighting game that feels like one you would buy? Nothing to install, one link or one file, on the phone you already have, and still with real weight behind the blows, rules worth learning and a story that gives a reason for each fight.

It started in December 2026 as a duel between two fighters on one rooftop, in a version called Ink. Within ten days it grew to six fighters, a seventh at the end of the story, six arenas, online play, replays and about 27,000 lines of TypeScript. Version 0.7 rebuilt the rules of the fight, 0.8 the light and the weight, 0.9 the faces, the story and the arenas, and 1.0 the picture, the balance and everything that still looked unfinished.

## Five rules it follows

1. **The first minute has to feel good.** Three presses of one or two buttons must give a real combination. Depth comes later, and it is never needed to enjoy the first fight.
2. **Everything has an answer.** No string, throw, jump or signature may win on its own. If a tactic works twice, the third time it should cost you.
3. **You should know why you lost.** The game says **Block low**, **Your turn** or **Opening** at the moment it matters, and the result screen gives one piece of advice and not ten.
4. **What you see is what is true.** A blow that looks as if it lands has landed. A glow, a pose or a sound always means the same thing, and nothing about the way you look changes how you fight.
5. **Smooth beats pretty.** If a phone has to choose, it keeps the frame rate and draws fewer pixels. The fight itself runs the same everywhere.

## What's new in it

Fighting games have had guards, throws and meters for a long time. These are the parts that are Vesper's own, or that you will seldom meet in a browser.

**A bar you can break in half.** Most of the game's drama comes from one decision. Half a bar keeps your attack going (Surge) or saves you from theirs (Break). A full bar is either one ultimate, or a signature with a Surge or a Break still in your pocket. There is no second resource to learn, and no moment when the bar has nothing to offer.

**Six ways of winning, one set of buttons.** Each trait changes what you want and not what you press. Kaia wants to keep hitting. Elara wants to be far away. Zuri wants you to miss. That is why somebody can move to a new fighter in a minute and still be learning her in a month.

**Repetition answers itself.** In many games against a computer, one good move repeated wins everything. Here the same string a third time running bounces off a guard and the sign **Opening** lights up. Rivals also learn the string you lean on and remember it in the next round.

**A whole match in about 2 KB.** The fight is a machine that always gives the same result for the same buttons. So a replay stores only the buttons, and the game plays the real fight again. That one decision pays for replays you can walk around in, highlight reels, online play that hides the delay, a server that can check who really won, and tests that play thousands of matches.

**Paintings that are alive.** Each arena is a painting around the ring with a second, hidden picture next to it. Its colors say what may move: red for air, green for water and leaves, blue for lamps. The sky reads that map as it is drawn, so clouds drift, waves run, windows go dark and a train goes by, for the price of a still picture. A heavy blow sends a ring through the painting, and the lanterns around you swing when it reaches them.

**Light that a phone can afford.** Real-time lighting is expensive. Vesper works out the hard part once, before the game ships, and stores it in each fighter's body: which way every point faces and how much sky it can see. In the fight, lighting a point takes a couple of multiplications, so a phone and a desktop show the same dusk.

**Ultimates as posters.** When an ultimate lands, the arena goes away and you get a moving poster in that fighter's colors, with her emblem, speed lines and one enormous word for each blow. It is drawn on the spot from simple shapes, so it weighs next to nothing.

![Six ultimates in the colors of the six fighters](Ultimates.jpg)

**A last opponent made out of the other six.** Vesper, the evening star, fights with what all of them taught her, and her ultimate is their six signatures in a row with one of her own. She costs almost nothing to download: her body is drawn on a page of another fighter's file and lit by the night sky.

**A story told inside the ring.** There are no cut-away films. The fighters stand where they are about to fight, and turn, count, bow, look away and talk. All 15 pairings have their own conversation, and each fighter has her own last meeting. Winners also get the last word after an ordinary fight, and it depends on whom they beat. There are 96 of those lines.

**All of it in one file.** Six fighters, six tracks of music, voices, arenas, fonts and the rules fit in a single page of about 24 MB that you can keep on a memory stick and open without a network.

## How a fight works under the hood

![A few frames of an ordinary exchange](Exchange.jpg)

The rules know nothing about the picture. `src/sim/` takes two sets of buttons, 60 times a second, and works out positions, hits, health and meter. It draws nothing and plays nothing. It never asks the clock, and every die it rolls comes from one seed that is saved with the match. Everything else, from the camera to the sparks to the rumble in your controller, watches it and reacts.

```text
buttons ──▶ the fight, 60 steps a second ──▶ cues ──▶ poses, camera, sparks
  ▲                     │                        ├──▶ sound, music, vibration
  │                     │                        └──▶ the signs and the score
keyboard, touch,        └──▶ copies to rewind to: online play, replays
controller, network,
the computer, a tape
```

- **Fixed steps.** The fight runs at 60 steps a second whatever your screen does. The picture is drawn between two steps, so a 120 Hz phone looks smoother and plays the same.
- **No better side.** Both players move from where the other one stood at the start of the step, and both halves of a trade are settled together. A test swaps the seats and expects exactly the mirrored fight.
- **Weight comes from stopping.** When a blow lands, both bodies freeze for a moment, longer for a heavier blow. Then the struck one travels. The camera, the sparks and the sound all start on the same step.
- **Forgiving hands.** Two buttons that belong together may arrive a moment apart, and a press that comes slightly early waits its turn. A press that has gone stale is forgotten, so you never see a move you asked for a second ago.
- **Online.** Each side plays on at once with its best guess of what the other pressed. When the real buttons arrive and the guess was wrong, the game rewinds and replays those steps before the next picture. In a ranked match the server plays the whole fight again from both players' buttons and ignores anybody's claim of having won.

## Designing six fighters

Each fighter is built from a school and a want. The school decides her shape: a boxer stays small behind her gloves, a capoeirista never stands still, a baguazhang fighter turns around you. The want decides her rules.

| Fighter   | The feeling                         | How the rules give it to you                            |
| --------- | ----------------------------------- | ------------------------------------------------------- |
| **Kaia**  | A fire that grows while you feed it | Embers that build as you hit and go out when you're hit |
| **Elara** | The calm of perfect distance        | More damage at the very tip of a kick                   |
| **Rumi**  | Slipping a punch by a hair          | Her step goes under highs and powers the next punch     |
| **Zuri**  | Making somebody swing at the air    | A miss against her turns her next strike into a counter |
| **Veyra** | Knowing what is about to happen     | Petals earned only by perfect timing                    |
| **Tara**  | Being a wall that walks             | Armor that takes one blow and has to come back          |

Every trait has a plain counter, and the card before each Arcade fight tells you what it is. They also come in three pairs who share a past, so each of them has one rival who means more than the others.

Their bodies began as one free base model. The faces, hair, costumes, gloves, wraps and shoes were sculpted over it by scripts in `tools/`, so a change to a sleeve is a change to a number that can be made again.

## Making it look like this

- **Painted, then built.** The skylines, the faces and the costume prints were painted with an image generator from written briefs, and every brief is printed in [Art](Art.md). The heads, hair, clothes, rings and motion around them are built and animated for the game in code.
- **Faces that act.** Nine pairs of eyes and ten mouths are mixed from what a fighter is doing, how tired she is and how loud her own line is at that moment.
- **Hair and cloth with weight.** Ponytails, sashes and coat tails are chains of points with a spring toward their shape, the arena's wind on them and a body they can't pass through. They never change a hit.
- **No keyframes.** Every pose is worked out from joints and targets. A planted foot stays planted while the hip turns, and no joint may turn faster than a set speed.
- **Developed like film.** Each arena has its own colors for shadow and sun. Bright things bleed a little light, and the skyline sits softly out of focus.
- **The camera works for the fight.** It stays out of the way most of the time, drops low for the blows that earn it and never plays the same move twice in a row.

![Before and during a match: wide, close, low, and back to the fight](Framing.jpg)

## Making it sound like this

- **Music written in code.** Two small Python scripts compose all the arena tracks note by note and loop them so that the end rings into the beginning.
- **Places made of noise.** Waves, wind, drizzle, crickets, a far city and the train are worked out from noise and filters while you play. Not a byte of it is downloaded.
- **Hits drawn, not recorded.** Each blow is built from oscillators and noise, and each arena gives it an echo of its own.
- **Seven voices.** The announcer and the six fighters are synthetic voices, each blended and shaped for her part. [Voices](Voices.md) says exactly how.

## Making the computer fair

It is easy to write a computer rival who wins by cheating. Vesper's rivals see what you see: your pose, and only after a delay about as long as a good player's. They never read your buttons. What changes with the level is how often they notice, how well they choose and how long they hesitate.

A beginner also shouldn't be flattened. On every level but Ace, a rival who has just hurt you gives you a moment. From Rival up, rivals keep track of what you lean on and come back with an answer in the next round, so you learn to mix your play because it works and not because a page told you to.

## Balancing by playing it thousands of times

Nobody can play 36 pairings on four levels by hand after every change. So the game plays itself.

| Check            | What it does                                                                                                    |
| ---------------- | --------------------------------------------------------------------------------------------------------------- |
| **Matchups**     | Everybody fights everybody from both seats. At 1.0 each fighter wins between 46% and 54% overall at every level |
| **Cheap tricks** | 43,200 matches in which one side repeats a single tactic. The check fails if any one of them wins half the time |
| **Soak**         | 216 full matches over all 36 pairings, looking for anything that breaks                                         |
| **Story**        | Every scene is read through by a test, so no line can hang or go missing                                        |
| **Motion**       | Joints are held to a top speed and feet to the floor, so nothing snaps or slides                                |
| **Demos**        | The fights in Watch demo are picked from thousands of candidates                                                |
| **Unit tests**   | More than 260, run on every change                                                                              |

Numbers only tell you whether a game is fair, not whether it's good. So on the way from 0.9 to 1.0 the game went to a separate critic who hadn't built it: an automated reviewer that looked through pictures of real matches and was asked to be harsh. Its complaints became the next round of work, and then it looked again. That went on for more than ten rounds.

## Making it run on a phone

- The game watches its own frame rate and changes the number of pixels, the detail of the bodies and the number of particles. It never slows the fight.
- Only the two fighters on screen are loaded. The rest come when you pick them.
- A fight on the lowest level takes very few drawing steps. Trails, sparks and hits share one.
- Blurred skies, lighting and portraits are prepared while loading or before shipping, never in the middle of a fight.
- The buttons follow two thumbs, upright or sideways. You can slide one thumb from Guard to a strike for a throw or a parry.

![Vesper on an upright phone and a sideways one](Phone.jpg)

## What didn't work

The useful part of any making-of. These are all in the project's history.

- **Rounds were too short.** With 1,000 health, whoever took the lead kept it. At 1,600 there is time to lose a lead and win it back.
- **Guarding used to break.** Early on, ordinary strikes could wear a guard down, so the best plan was never to defend. Now only signatures can do it, and defending is where comebacks begin.
- **Jumping in again and again won matches.** So did one throw and one string. Each time the fix was an answer the player can learn, and not a weaker move.
- **The step from Rival to Ace was too big, and even Ace could be tricked.** So Veteran stands between them, and rivals now jab into the gaps of a string.
- **Too many big moments.** Once every blow shook the screen and wrote a word, none of them mattered. The big words, the low camera and the slow motion now have to be earned.
- **Beautiful things in the way.** Lantern posts grew out of heads, flags crossed faces, sparks covered the person they were meant to flatter. A good part of 1.0 is simply clearing the view.
- **Necks that turned too far.** A struck head used to spin faster than a neck can. Now it has a limit, and it looks heavier for it.

## What it can't do yet

- Ranked matches and private rooms need the small server in this repository. The one-file version has everything else.
- Online play is at its best between players who are not too far apart.
- There are lines on screen for all of the story, and spoken ones only for the announcer, entrances, victories and ultimates.
- The game is in English only, and the keys can't be changed in the menu.
- It wants a recent browser with WebGPU or WebGL 2.

## Made with

| Part                 | What it uses                                                                                   |
| -------------------- | ---------------------------------------------------------------------------------------------- |
| **The game**         | TypeScript, [Three.js](https://threejs.org) on WebGPU with WebGL 2 behind it, Vite and esbuild |
| **Server**           | A Cloudflare Worker with a D1 database, or a small Node host for a local network               |
| **Body**             | VRoid Project's free base model, reshaped and dressed for each fighter                         |
| **Faces, skies**     | An image generator, from the briefs in [Art](Art.md)                                           |
| **Voices**           | Kokoro-82M, blended and shaped as told in [Voices](Voices.md)                                  |
| **Music, effects**   | Python and numpy, no samples                                                                   |
| **Models, textures** | Scripts in `tools/`, run again whenever something changes                                      |

Licenses and credits are in the [notices](../public/credits.txt). If you would like to add to it, [Contributing](../CONTRIBUTING.md) says how.
