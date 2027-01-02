// Lighten the shadow painted under Tara's lip.
//
// Seen from the front it is a soft crescent. Her chin stretches it into a dark
// wedge, so take most of it out of her face and out of every other mouth.
//
//   node tools/retouch.mjs && node tools/detail.mjs tara && node tools/relief.mjs tara
import fs from 'node:fs'
import sharp from 'sharp'
import { open } from './glb.mjs'

const keep = 0.3
async function soften(data, boxes, save) {
  const { data: p, info } = await sharp(data).raw().toBuffer({ resolveWithObject: true })
  const n = info.channels
  let done = 0
  for (const [left, top, right, bottom] of boxes) {
    // The clean skin just below the shadow.
    const skin = [0, 1, 2].map((c) => p[((bottom - 1) * info.width + ((left + right) >> 1)) * n + c])
    for (let y = top; y < bottom; y++)
      for (let x = left; x < right; x++) {
        const o = (y * info.width + x) * n
        const dark = skin[1] - p[o + 1]
        // Lips are far redder than skin, shaded or not.
        if (dark < 7 || p[o] - p[o + 1] > 100) continue
        for (let c = 0; c < 3; c++) p[o + c] = Math.round(skin[c] + (p[o + c] - skin[c]) * keep)
        done++
      }
  }
  console.log(done, 'points lightened')
  return save(sharp(p, { raw: info })).toBuffer()
}
const tara = open('tara')
tara.picture = await soften(tara.picture, [[448, 944, 600, 1000]], (s) =>
  s.jpeg({ quality: 94, chromaSubsampling: '4:4:4' }),
)
tara.save()
const sheet = 'public/art/tara-face.webp'
const mouths = Array.from({ length: 9 }, (_, i) => {
  const x = (i % 5) * 200 + 50,
    y = 704 + Math.floor(i / 5) * 120
  return [x, y + 88, x + 100, y + 119]
})
fs.writeFileSync(
  sheet,
  await soften(fs.readFileSync(sheet), mouths, (s) => s.webp({ quality: 88, alphaQuality: 90, effort: 6 })),
)
