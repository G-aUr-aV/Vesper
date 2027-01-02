// Bake a looping panorama and a dry printed rooftop. No runtime city meshes,
// light maps or water buffers. Seam transitions are part of the offline atlas.
import sharp from 'sharp'
const out = 'public/art/'
const painted = await Promise.all(
  ['sunset', 'nightfall'].map((n) =>
    sharp('.studio/' + n + '.png')
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true }),
  ),
)
const { width: w, height: h } = painted[0].info
if (painted.some((p) => p.info.width !== w || p.info.height !== h || p.info.channels !== 3))
  throw Error('Panoramas need matching dimensions')
const span = 2048,
  over = w - span
const sky = Buffer.alloc(2 * span * h * 3)
for (let i = 0; i < 2; i++) {
  const a = painted[i].data,
    b = painted[1 - i].data
  for (let y = 0; y < h; y++)
    for (let x = 0; x < span; x++) {
      const u = Math.min(1, x / over)
      const f = u * u * (3 - 2 * u)
      const src = (y * w + x) * 3,
        dst = (y * span * 2 + ((x + i * span + (span * 2 - (over >> 1))) % (span * 2))) * 3
      for (let j = 0; j < 3; j++)
        sky[dst + j] = f === 1 ? a[src + j] : Math.round(a[src + j] * f + b[src + span * 3 + j] * (1 - f))
    }
}
await sharp(sky, { raw: { width: 2 * span, height: h, channels: 3 } })
  .webp({ quality: 95 })
  .toFile(out + 'panorama.webp')

const svg = (body) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="2048" height="2048" viewBox="-1024 -1024 2048 2048">${body}</svg>`,
  )
const turn = (r, body) => `<g transform="rotate(${r})">${body}</g>`
const circle = (r, stroke, n, dash = '') =>
  `<circle r="${r}" fill="none" stroke="${stroke}" stroke-width="${n}" stroke-dasharray="${dash || 'none'}"/>`
const logo = '<path d="M-169 -82L-71 -53L0 22L72 -53L169 -82L0 103Z M-81 -90L0 -61L81 -90L0 0Z"/>'
let mat = `<defs>
 <linearGradient id="ink" x1="0" y1="0" x2=".38" y2="1">
 <stop stop-color="#89507a"/><stop offset=".48" stop-color="#56537c"/><stop offset=".99" stop-color="#2c315a"/>
 </linearGradient>
 <radialGradient id="rim">
 <stop stop-color="#c7848b" stop-opacity=".20"/><stop offset=".6" stop-color="#af5e8c" stop-opacity=".08"/>
 <stop offset=".88" stop-color="#282452" stop-opacity=".25"/><stop offset="1" stop-color="#15102d" stop-opacity=".84"/>
 </radialGradient>
 <pattern id="tile" patternUnits="userSpaceOnUse" height="256" width="256">
  <path d="M0 256V0H256" fill="none" stroke="#20182d" stroke-width="4"/>
  <path d="M4 256V4H256" fill="none" stroke="#edc4dc" stroke-width="1" opacity=".48"/>
  <path d="M8 17V8H17M248 17V8H239M8 239V248H17M248 239V248H239" stroke="#272137" stroke-width="2" fill="none"/>
 </pattern>
 </defs>
 <rect x="-1024" y="-1024" width="2048" height="2048" fill="url(#ink)"/>
 <circle r="1024" fill="url(#rim)"/>
 <circle r="1024" fill="url(#tile)" opacity=".56"/>
 <g transform="translate(0 -12) scale(1.42)" fill="#cbbdd2" opacity=".85">${logo}</g>
 <text x="0" y="188" font-family="DejaVu Sans" font-weight="bold" font-size="36" text-anchor="middle" letter-spacing="15" fill="#c5b7cd">VESPER</text>`
mat +=
  circle(290, '#c3a6c7', 3) +
  circle(301, '#cbb9d3', 5, '26 13.4') +
  circle(790, '#bea8bd', 6) +
  circle(812, '#d4c2d5', 3) +
  circle(897, '#231e3f', 133) +
  circle(969, '#be728e', 3) +
  circle(1001, '#ffb873', 5)
for (let a = 0; a < 360; a += 15) {
  const flame = a % 90 === 0 || a % 90 === 15 || a % 90 === 75
  const c = flame ? '#ff9266' : '#66d4ff'
  let section = `<path fill="none" stroke="#4f466b" stroke-width="3" d="M-103 -851L-77 -940H110M-81 -860L-62 -897H71"/>
    <path d="M-91 -939H-41L-55 -902H-105Z" fill="${c}"/>
    <path d="M72 -939H90L75 -902H57ZM96 -939H106L91 -902H81Z" fill="#76658a"/>
    <path d="M-104 -970H105" stroke="${c}" stroke-width="8"/>
    <path d="M-55 -754L0 -732L55 -754L0 -714Z" fill="#c6aec4" opacity=".77"/>
    <path d="M-11 -789V-763L0 -758L11 -763V-789" fill="#edd4d3"/>`
  if (a % 45 === 0) {
    // The crowd sits outside the ring, and so does the camera.
    section += `<text transform="translate(0 -867) rotate(180)" y="11" font-size="31" font-family="DejaVu Sans" font-weight="bold" font-style="italic" text-anchor="middle" fill="#d0bdd9" letter-spacing="6">DISTRICT</text>
      <path d="M-78 -469H78M-32 -455H32" stroke="#9186a6" stroke-width="3"/>`
  } else
    for (let j = -5; j <= 5; j++)
      section += turn(j, `<rect y="-891" width="6" height="38" fill="#685983"/>`)
  mat += turn(a, section)
}
// A quiet repeating side panel in the unused top-left corner. The horizontal
// glints sit just under the rim. The lower part falls away behind touch controls.
mat += `<g transform="translate(-1016,-1016)">
 <defs><linearGradient id="skirt" x1="0" y1="0" x2="0" y2="1">
 <stop stop-color="#3a3054"/><stop offset=".4" stop-color="#1b1937"/><stop offset=".95" stop-color="#100e21"/></linearGradient></defs>
 <rect x="-8" y="-8" width="272" height="272" fill="url(#skirt)"/>
 <path d="M-8 4H264" stroke="#9380aa" stroke-width="5"/>
 <path d="M-8 13H264M-8 28H264" stroke="#140f2d" stroke-width="7"/>
 <path d="M0 17H126L112 23H0Z M154 17H165L159 23H148Z M172 17H183L177 23H166Z" fill="#d18a91"/>
 <path d="M0 44H45L105 105H188L248 44H257 M68 44L110 84H188L228 44" stroke="#433554" stroke-width="5" fill="none"/>
 <path d="M-8 36H264M-8 123H264" stroke="#0a0b1f" stroke-width="7"/>
 <path d="M84 52H160L150 60H92Z" fill="#6c678c"/>
 </g>`
await sharp(svg(mat))
  .removeAlpha()
  .webp({ quality: 94 })
  .toFile(out + 'mat.webp')
