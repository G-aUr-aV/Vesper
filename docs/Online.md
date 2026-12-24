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
While the peer link is healthy, the lobby checks in about once every five
seconds without a live input packet. A brief server interruption can pass
without stopping play. An extended outage can still close the match. Both
players send their input histories for verification at the end.

Private rooms are unrated. **Find ranked match** pairs waiting players by
rating proximity, with older searches winning ties. Brand-new players start
at 1,200. The standings show the top ten after at least one ranked match.
Conceding a live match gives the other seat the win. Leaving before both
players are ready cancels the pairing. A stale connection with no resolution
can close unrated. The leave dialog keeps the match running.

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
- Offline progression, medals and settings stay in local browser storage.
  No appearance affects reach, damage or health.

## How a match runs

Combat runs in 60 Hz ticks. The two clients send quantized directions, buttons
and acknowledgments in overlapping packets. Fast Direct play buffers one input tick
(about 17 ms) with a twelve-tick rollback window. Three consecutive round-trip
samples over 32 ms increase the input buffer to two ticks for that match.
A client that starts late can catch up by up to two extra ticks per rendered
frame using received inputs. Relay uses five ticks of delay and twenty-two
rollback ticks, including after a switch. Extra buffered frames carry held
directions and guard without repeating a press. A short prediction can repeat movement or a held
guard. A new attack always requires a real input. Late packets restore and
replay the affected frames. Audio and hit effects wait for confirmation.
When the prediction window fills, the simulation waits for the opponent.
Actual responsiveness depends on both devices and their network path.

## Build and verify

`npm run dev` serves Vite and an in-memory SQLite implementation of the lobby
on loopback. Two isolated browser contexts can play each other. Restarting the
development server discards the local rankings. `npm run preview` serves only
the static client. The offline HTML works on its own.

`npm run package` produces `release/Vesper-Worker.zip`. Extract it into a fresh
directory. It contains an ESM fetch handler in `worker/index.js`, all browser
assets inside that module, and ordered SQL migrations under `drizzle/`. The
server expects a D1 binding named `DB`. Serve the shell and `/api/arena` at
the same origin. Only POST is accepted at the lobby. Apply pending migrations
in order before serving new traffic. Never reapply or edit a migration that
has already run.

Aftershock 0.5 uses protocol version 5. For a 0.4 database, apply only
`drizzle/0002_guest_fighter.sql`. It adds a nullable `rival` column to
`bouts`. Existing rows with a null rival resolve to the original opponent.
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
real private match in two browser contexts. Set `MINIFLARE_PATH` to a local
Miniflare package directory when installed outside the project.

For a cross-engine match with Playwright WebKit installed, use
`node tools/worker-test.mjs workerd browser webkit`. The host plays with a
keyboard in Chromium. The guest joins and kicks on a touch viewport in WebKit.
This check runs the packaged game on loopback with a disposable database. It
does not contact the private Site or change live standings.
