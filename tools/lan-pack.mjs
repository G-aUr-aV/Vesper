// Run after npm run build:worker. Reuse the exact same game and lobby.
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, renameSync, writeFileSync } from 'node:fs'
import path from 'node:path'
const root = mkdtempSync('.temp/lan-')
const game = path.join(root, 'Vesper-LAN')
mkdirSync(path.join(game, 'server'), { recursive: true })
execFileSync('unzip', ['-q', 'release/Vesper-Worker.zip', 'worker/index.js', 'drizzle/*', '-d', game])
renameSync(path.join(game, 'worker/index.js'), path.join(game, 'arena.mjs'))
copyFileSync('server/sqlite.mjs', path.join(game, 'server/sqlite.mjs'))
copyFileSync('tools/lan-host.mjs', path.join(game, 'play.mjs'))
copyFileSync('LICENSE', path.join(game, 'LICENSE'))
writeFileSync(
  path.join(game, 'README.txt'),
  `Vesper Aftershock · Local hotspot edition

On a computer with Node.js 24, join the same private hotspot as the players.
In this folder run node play.mjs and follow the terminal instructions.
Open the printed HTTP address in a browser on each device. Go to Online.
Host a private room and enter its six-character code on the other device.

Try Direct first. If the connection is unstable, try Relay from the lobby.
In this edition the host computer runs the lobby and fallback relay.
No internet connection or npm install is required after downloading the kit.
Use only on trusted Wi-Fi. Other devices on that network may reach the
server. The local page and lobby use plain HTTP. Some browsers limit
graphics or Direct on HTTP. If a firewall prompt appears, allow access
only on your private network. The hotspot must allow peer connections.
Use Ctrl+C to stop hosting. The host forgets room data when it exits.
Recent fights stay in the browser. No progress sync with the public Site.
Credits are served at /credits.txt.
`,
)
execFileSync('zip', ['-q', '-r', '-X', 'launch.zip', 'Vesper-LAN'], { cwd: root })
renameSync(path.join(root, 'launch.zip'), 'release/Vesper-LAN.zip')
console.log('Created release/Vesper-LAN.zip')
