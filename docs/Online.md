# Online play

## Play a friend

Each player selects a fighter on their own title screen before entering
**Online**. The **VS** selector is for local opponents. On the server build,
open **Online → Create private room**. Tap the six-character
code to copy it. On a second device, open the same Site, enter that code in
**Online** and press **Join**. The host picks the stage. If both players choose
the same fighter, the second wears a contrasting color. A room code cannot grant access to a
private Site. An owner-only playtest works with two devices signed into the
owner's account. Two ordinary tabs usually share a player ID.

After a private fight, tap **Fight again** on both devices. The room keeps
the score and seats. Each player can choose a fighter in the result panel.
The host can tap **Change arena** to cycle the five venues. Your opponent
sees your choices and ready state. Tap **Ready · Undo** to unlock your pick
while waiting. Each new match has a fresh connection, so even after a drop
the room can try Direct again. Leaving, conceding, refreshing the page or
losing contact for two minutes between fights ends the series. The code
cannot be used to replace a player or rejoin an ongoing fight.

**Private rooms try Direct first.** Both players can leave the private link
on **Direct**, including when sharing Wi-Fi. Check the label below the timer.
**Direct** means the browsers exchange controls over a WebRTC data channel.
A direct path can also cross the internet. The label does not certify a LAN path.
If either browser cannot connect, or the data channel fails during a fight,
both players switch to **Relay** in the same room. A player who requested Direct
will see **Relay fallback**. Isolated guest Wi-Fi can prevent a direct link.

**Ranked matches default to Relay.** The private and ranked switches are
independent and apply to this tab. Choosing Relay on either device keeps both
on Relay. Direct uses Cloudflare STUN and may reveal your IP address to your
opponent. Choose Relay for privacy. No camera or microphone is needed.

A Direct match still needs the server for pairing, room status and scoring.
On a healthy private Direct path the lobby checks in asynchronously every
20 seconds. Ranked Direct keeps the five-second check. These are presence
messages. Live controls stay on the data channel. The lobby also handles
fallback, concessions and verification. Both players submit their own input
histories at the end. A private Direct fight can continue through a lobby
outage while both peers are still exchanging controls. If verification is
unavailable, the client can show a local, unrated result. A new match needs
the server. A dropped peer and a dropped lobby together can stop play.

Private rooms are unrated. **Find ranked match** pairs waiting players by
rating proximity, with older searches winning ties. Brand-new players start
at 1,200. The standings show the top ten after at least one ranked match.
Conceding a live match gives the other seat the win. Leaving before both
players are ready cancels the pairing. A stale connection with no resolution
can close unrated. The leave dialog keeps the match running.

## Understanding a slow match

Tap the connection line below the result or open **Online → Recent fights**.
A transition like **Direct → Relay at 9.2s** includes the local reason.
Starting on Relay after a setup timeout is recorded separately. Use the
match reference to compare both sides of a fight. The reference grants no
access to the server or room.

- A high p95 ping or a long packet gap with steady FPS suggests a network
  or message delivery issue. Jitter is the average difference between
  consecutive round trips. Estimated loss counts missing sequence numbers
  between the first and last Direct packets seen, allowing for reordering.
  It cannot measure missing packets at either end or isolate the Wi-Fi hop.
- A large gap between average FPS and the 1% low (the speed of the slowest
  1% of frames) suggests uneven rendering. Browser scheduling can delay
  both drawing and network events. CPU and draw timings measure browser
  work and submission time. They exclude GPU execution.
- Many deep rollbacks mean the other player's inputs are arriving after
  prediction. Wait time measures actual simulation stalls. **Settings →
  Show FPS** adds live input delay, missing ticks and rollback count.
- Several causes can produce the same symptoms. Only new matches
  generate reports. Sudden shutdown or network loss may leave a partial
  report or none.

- The report also shows the longest interval between local input sends,
  the largest browser send queue and, where available, peak ICE round-trip
  time. ICE is sampled every two seconds and can be stale. Compare both
  players’ reports. A long send gap can reflect either a busy browser or
  a full send queue. These counters cannot identify a faulty router.

## Storage and trust

- Each browser generates a random ID for this Site. It stays in local storage
  or, when blocked, in memory for the page lifetime. Clearing the ID starts a
  new ranked profile. The server stores a hash, generated handle, rating, win
  count, game count and join time in `fighters`. There is no account recovery.
- `bouts` contains room membership, stage, both fighter IDs, costumes, connection
  information, the latest relay packets and each player's submitted match
  inputs. Finalizing a match clears the signals, packets and input tapes.
  Expired rooms become inaccessible and are removed in batches on subsequent
  lobby activity. The game does not run scheduled cleanup.
- A browser sends its own controls. The server simulates the submitted pair
  of input histories with the same rules and ignores client winner claims.
  The result and both rating changes share one transaction. Ratings are
  experimental. Replay validation cannot establish a person's identity,
  eliminate automation, or prevent players from coordinating.
- Each fight has a new random reference. The server uses it in `match_stats`
  to pair two bounded performance summaries with the arena, fighters, result
  and round score. A Direct-to-Relay switch is also logged at fallback, even
  before settlement. Reports include connection and frame statistics, generic
  connection type when available, render settings and up to 60 five-second
  samples. No room code, persistent player ID, name, IP, signal data or
  inputs go into this table. The temporary room contains the same reference
  until reused or cleaned up. Reports are untrusted and never affect ratings.
  Rows older than seven days are deleted on the next rank, search, create
  or join. There is no public reporting endpoint for reading them.
- This browser keeps a text summary for the last eight online fights and
  removes entries older than seven days when history is read. Clearing site
  data also clears the browser's ranked identity.
- Offline progression, medals and settings stay in local browser storage.
  No appearance affects reach, damage or health.

## How a match runs

Combat runs in 60 Hz ticks. The two clients send quantized directions, buttons
and acknowledgments in overlapping packets. Direct uses binary datagrams
and five short probes during setup. Input delay ranges from zero to five
ticks with a twelve-tick rollback window. After a private Direct input stall
lasting at least 50 ms resolves, the window temporarily expands to 18 ticks.
It returns to 12 after six seconds when the outstanding predictions fit.
This trades fewer pauses for potentially larger corrections. After startup,
a private channel can wait 1.15 seconds for input before switching, while
an actual close or connection failure still triggers immediate fallback.
A crowded send queue defers new packets. The next one repeats unacknowledged
input, including button presses. The median of recent round trips,
jitter and peer feedback guide changes. Three sustained high samples can add
a tick. Ten quiet samples can remove one. A decrease drains previously sent
input before reading the next controller sample. Both transports can recover
from a late start or uneven loss.
A client that starts late can catch up by up to two extra ticks per rendered
frame using received inputs. Relay uses five ticks of delay and twenty-two
rollback ticks, including after a switch. Extra buffered frames carry held
directions and guard without repeating a press. Prediction carries movement
for up to six ticks. An existing guard keeps its height through the rollback
window. A new attack always requires a real input. Late packets restore and
replay the affected frames. Audio and hit effects wait for confirmation.
When the prediction window fills, the simulation waits for the opponent.
Actual responsiveness depends on both devices and their network path.

## Play on a private hotspot without internet

Build with `npm run build:worker` followed by `node tools/lan-pack.mjs`.
Unzip `release/Vesper-LAN.zip` on a computer with Node.js 24. Join the same
trusted network as the players. Run `node play.mjs` from the extracted folder
and open the printed address on both devices. If prompted, choose the address
of the hotspot interface. Use Online to create and join a private room.
The computer can also be a player. Stop the server with Ctrl+C.

This edition serves the game and lobby over HTTP on one private IPv4 address
and port 8188. Anyone on that network who can reach it can open the game.
Use a trusted hotspot that allows peer connections. Some browsers limit
WebGPU or WebRTC on HTTP. This host skips external STUN, uses local SQLite
in memory and runs private Relay locally with a 20 ms target poll period.
The host must stay awake. Local reports disappear from the server at exit.
Browser history and progress are specific to that local address.
The public Site still needs internet for pairing and rematches.

## Build and verify

`npm run dev` serves Vite and an in-memory SQLite implementation of the lobby
on loopback. Two isolated browser contexts can play each other. Restarting the
development server discards the local rankings. `npm run preview` serves only
the static client. The offline HTML works on its own.

`npm run package` produces `release/Vesper-Worker.zip`. Extract it into a fresh
directory. It contains an ESM fetch handler in `worker/index.js`, the browser
assets inside that module, and ordered SQL migrations under `drizzle/`. A
hosted Worker may weigh 10 MB compressed, so this one leaves out the four
newer arena themes and plays the Midnight District theme in every arena. The
offline HTML, the static ZIP and the LAN kit carry all five. The
server expects a D1 binding named `DB`. Serve the shell and `/api/arena` at
the same origin. Only POST is accepted at the lobby. Apply pending migrations
in order before serving new traffic. Never reapply or edit a migration that
has already run.

Aftershock 1.0.0 uses protocol version 11, because the combat rules changed.
Update the server and the page together: a player on 0.9 and a player on 1.0
can't meet in a lobby. There is no database change from 0.6.0 through 1.0.0. For a 0.5 database, apply only
`drizzle/0003_series.sql`. For a 0.4 database, apply
`drizzle/0002_guest_fighter.sql` first. The new migration adds series fields
to `bouts` and creates `match_stats`. Existing ranked profiles are preserved.
For a fresh database, start with the first migration. Allow live matches to
finish before switching versions and have both players reload the game.

For ChatGPT Sites, use an owner-private Worker project. Keep that project's own
identity in its hosting manifest and add `"d1": "DB"`. Omit the static directory.
Use the Worker ESM starter, copy the bundled entry into `worker/index.js` and
keep the migrations in `drizzle/` at the checkout root. Build and validate,
then package the server output, hosting manifest and ordered migrations with
the Sites tools. The portable source and release archives contain no private
project identity or repository credentials.

`npm run check:worker` compares the packaged response for every Vite file and
verifies ranked scoring against SQLite. `npm run check:online` plays private,
ranked and direct-to-relay games in two Chromium profiles on loopback.
Run `node tools/online-test.mjs` with one of `blocked`, `no-rtc`, `relay`,
`silence` or `outage` to check denied setup, missing WebRTC, a guest opting
out, one-way peer loss or an interrupted lobby. The outage test deliberately
fails requests only in its local browser contexts.
If Miniflare 4 is available locally, `node tools/worker-test.mjs workerd browser`
also serves the exact Worker bytes with a disposable D1 database and plays a
real private match in two browser contexts. Append `series` for two complete
games including changed fighters and arena, touch readiness and history.
Use `node tools/online-test.mjs silence series` to interrupt one direction of
the data channel and check fallback, undo, reselection and the next match.
`node tools/net-bench.mjs` measures packet bytes and simulated tick CPU
cost on synthetic inputs without a renderer or actual network. Set `MINIFLARE_PATH` to a local
Miniflare package directory when installed outside the project.

For a cross-engine match with Playwright WebKit installed, use
`node tools/worker-test.mjs workerd browser webkit`. The host plays with a
keyboard in Chromium. The guest joins and kicks on a touch viewport in WebKit.
This check runs the packaged game on loopback with a disposable database. It
does not contact the private Site or change live standings.

## Local performance checks for 0.6

The same synthetic loop in `tools/net-bench.mjs` ran with Node 24 on Linux
ARM64 against 0.5 and 0.6. With no queued packets, the median of five runs
went from 2.84 to 1.49 microseconds per tick. Mean input payload went from
44.3 to 22 bytes. With a four-packet backlog the medians were 12.70 and
11.64 microseconds, and payloads averaged 67.7 and 49.9 bytes. Those timings
include encoding and decoding and exclude network overhead and rendering.
The tick cost alone did not justify moving combat to a separate worker.

One-way loss in the browser rehearsal left a player ahead after fallback.
Allowing the trailing player to catch up on confirmed Relay frames reduced
the deepest correction on the affected browser from 18 to 14 ticks and
the number of corrections from 193 to 115 in a repeat run. Network timing
varies. These local figures do not predict FPS or delay on a particular phone.
