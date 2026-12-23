// Pre-bake the four additional horizon loops and all arena-select thumbnails.
// Run from the project root with "node tools/horizons.mjs".
import sharp from 'sharp'

// Art-directed overlap leaves the two edges of each illustration aligned.
const spans = { shrine: 2152, neon: 2128, summit: 2146, tide: 1980 }
const out = 'public/art/'
const feather = 6

// Find a path through the overlap where the two edges resemble each other.
// A narrow blend along that path keeps trees, roof lines and windows crisp.
function seam(data, width, height, span) {
  const overlap = width - span
  const cost = new Float64Array(overlap * height).fill(Infinity)
  const previous = new Int16Array(cost.length)
  let end = cost.length - overlap + feather
  for (let y = 0; y < height; y++) {
    for (let x = feather; x < overlap - feather; x++) {
      const i = y * overlap + x
      const src = (y * width + x) * 3
      let diff = 0
      for (let c = src; c < src + 3; c++) diff += Math.abs(data[c] - data[c + span * 3])
      cost[i] = diff
      if (y > 0) {
        const up = i - overlap
        const side = cost[up - 1] < cost[up + 1] ? -1 : 1
        const step = cost[up + side] + 3 < cost[up] ? side : 0
        previous[i] = step
        cost[i] += cost[up + step] + (step ? 3 : 0)
      }
      if (y === height - 1 && cost[i] < cost[end]) end = i
    }
  }
  const cut = new Int16Array(height)
  for (let y = height - 1; y >= 0; y--) {
    cut[y] = end % overlap
    end += previous[end] - overlap
  }
  return cut
}

async function bake(name) {
  const { data, info } = await sharp('.studio/' + name + '.png')
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  const { width, height } = info
  if (width !== 2172 || height !== 724 || info.channels !== 3)
    throw Error('Expected a 2172x724 RGB panorama')
  const span = spans[name]
  const cut = seam(data, width, height, span)
  const sky = Buffer.alloc(span * height * 3)
  const margin = (width - span) / 2
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < span; x++) {
      const src = (y * width + x) * 3
      const dst = (y * span + ((x + span - margin) % span)) * 3
      const t = Math.min(1, Math.max(0, 0.5 + (x - cut[y]) / (feather * 2)))
      const weight = t * t * (3 - 2 * t)
      for (let c = 0; c < 3; c++) {
        const a = data[src + c]
        sky[dst + c] = weight === 1 ? a : Math.round(a * weight + data[src + c + span * 3] * (1 - weight))
      }
    }
  }
  await sharp(sky, { raw: { width: span, height, channels: 3 } })
    .webp({ quality: 93, effort: 5 })
    .toFile(out + name + '.webp')
}

await Promise.all(Object.keys(spans).map(bake))
for (const name of ['panorama', ...Object.keys(spans)]) {
  const source = name === 'panorama' ? 'sunset' : name
  await sharp('.studio/' + source + '.png')
    .resize(360, 144, { fit: 'cover' })
    .webp({ quality: 88 })
    .toFile(out + name + '-thumb.webp')
}
