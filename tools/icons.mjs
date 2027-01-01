// Draws the home-screen icons from the same two strokes as the loading mark.
// node tools/icons.mjs
import sharp from 'sharp'
const mark = 'M-169 -82L-71 -53L0 22L72 -53L169 -82L0 103Z M-81 -90L0 -61L81 -90L0 0Z'
/** `room` is how much of the width the mark fills; `round` the corner, 0 for a masked icon. */
const draw = (room, round) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-256 -256 512 512">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#1b0f3a"/><stop offset=".58" stop-color="#6a1f55"/><stop offset=".78" stop-color="#1a0c26"/><stop offset="1" stop-color="#0b0712"/>
    </linearGradient>
    <linearGradient id="sun" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffd98a"/><stop offset="1" stop-color="#ff7440"/>
    </linearGradient>
    <linearGradient id="red" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ff6a4a"/><stop offset="1" stop-color="#e0142f"/>
    </linearGradient>
    <clipPath id="edge"><rect x="-256" y="-256" width="512" height="512" rx="${round}"/></clipPath>
  </defs>
  <g clip-path="url(#edge)">
    <rect x="-256" y="-256" width="512" height="512" fill="url(#sky)"/>
    <circle cx="0" cy="-4" r="${(room * 152).toFixed()}" fill="url(#sun)"/>
    <g transform="translate(0 34) scale(${(room * 1.28).toFixed(3)})">
      <path d="${mark}" fill="#0b0712" stroke="#0b0712" stroke-width="26" stroke-linejoin="round"/>
      <path d="${mark}" fill="url(#red)"/>
      <path d="M-169 -82L-71 -53L0 22L72 -53L169 -82L72 -40L0 38L-71 -40Z" fill="#ffe9d2" opacity=".85"/>
    </g>
  </g>
</svg>`
for (const [name, size, room, round] of [
  ['icon-192', 192, 1, 104],
  ['icon-512', 512, 1, 104],
  ['icon-mask', 512, 0.78, 0],
]) {
  const out = `public/${name}.png`
  const { size: bytes } = await sharp(Buffer.from(draw(room, round)), { density: 144 })
    .resize(size, size)
    .png({ palette: true, colours: 128, effort: 10, compressionLevel: 9 })
    .toFile(out)
  console.log(out, bytes)
}
