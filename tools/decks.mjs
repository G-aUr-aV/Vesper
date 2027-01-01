// Color, wear, surface seams, center emblems and rim trim are painted once.
// One texture per stage, one draw for the deck and apron together.
import sharp from 'sharp'

const palettes = {
  shrine: ['#685391', '#332953', '#251c37', '#f2b2eb', '#ef8079'],
  neon: ['#474174', '#1e224d', '#121132', '#61e4ff', '#ff528a'],
  tide: ['#b9705b', '#764247', '#422538', '#f8d187', '#71f6dc'],
  summit: ['#7b98b2', '#385572', '#233456', '#d1f5ff', '#ffb66c'],
  evenfall: ['#6a4fa6', '#2c2166', '#17113f', '#ffdca6', '#ff8f8c'],
}
const motifs = {
  shrine:
    '<path d="M0 0C-132-115-73-187-33-210L0-180L33-210C73-187 132-115 0 0" fill="none" stroke-width="12"/>',
  neon: '<path d="M-130-24 Q-112-180 36-160 Q180-140 130-17 Q106-146 33-114 Q-52-88-130-24 Z M-99-44L-15-11L-50 36 Z" stroke="none"/><circle cx="65" cy="-138" r="8" fill="#222336" stroke="none"/>',
  tide: '<path d="M0-75L-21-121L0-224L21-121Z" stroke="none"/>',
  summit:
    '<path d="M0-35V-213 M-68-160L0-113L68-160 M-34-188L0-164L34-188 M-22-48L0-77L22-48" fill="none" stroke-width="11"/>',
  evenfall:
    '<path d="M0-46L-19-108L0-262L19-108Z M33-33L55-92L118-118L92-55Z" stroke="none"/><path d="M-96-196A218 218 0 0 1-28-216 M34-172A175 175 0 0 1 84-154" fill="none" stroke-width="5"/>',
}
const ring = (r, c, n = 3, d = '') =>
  `<circle r="${r}" fill="none" stroke="${c}" stroke-width="${n}" stroke-dasharray="${d || 'none'}"/>`
const repeat = (n, s) =>
  Array.from({ length: n }, (_, i) => `<g transform="rotate(${(i * 360) / n})">${s}</g>`).join('')
const wanted = process.argv.slice(2)
for (const [id, [light, dark, ink, line, accent]] of Object.entries(palettes)) {
  if (wanted.length && !wanted.includes(id)) continue
  const timber = id === 'tide' || id === 'shrine'
  const grain = timber
    ? 'M0 0H512 M0 128H512 M0 256H512 M0 384H512 M256 256V384 M0 0V128 M0 384V512'
    : 'M0 0H512 M0 256H512 M0 0V512 M256 0V512'
  let body = `<defs>
    <radialGradient id="wood" cx="48%" cy="31%" r="77%"><stop stop-color="${light}"/><stop offset=".79" stop-color="${dark}"/><stop offset="1" stop-color="${ink}"/></radialGradient>
    <pattern id="lines" width="512" height="512" patternUnits="userSpaceOnUse"><path d="${grain}" transform="translate(0,4)" stroke="${line}" stroke-width="1" opacity=".3"/><path d="${grain}" stroke="${ink}" stroke-width="5" opacity=".8"/></pattern>
  </defs><rect x="-1024" y="-1024" width="2048" height="2048" fill="${ink}"/><circle r="1016" fill="url(#wood)"/>
  <circle r="893" fill="url(#lines)"/>`
  let seed = 5317041
  const r = () => (seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296
  for (let i = 0; i < 1800; i++) {
    const x = r() * 1800 - 900,
      y = r() * 1800 - 900
    if (Math.hypot(x, y) > 930) continue
    const w = r() * (timber ? 290 : 80)
    body += `<path d="M${x | 0} ${y | 0} q${Math.round(w / 3)} -3 ${w | 0} 0q${-Math.round(w / 2)} ${(r() * 4 + 1) | 0} ${-w | 0} 0" fill="${r() < 0.5 ? line : ink}" opacity="${r() * 0.09}"/>`
  }
  body += `<g opacity=".52" fill="${line}" stroke="${line}">${repeat({ shrine: 5, neon: 2, tide: 16, summit: 6, evenfall: 4 }[id], motifs[id])}
  ${ring(254, line)}${ring(277, line, 7, '103 42')}${ring(708, line, 2)}
  ${repeat(12, '<path d="M-20-705L0-674L20-705L0-693Z"/><path d="M-102-698L0-662L102-698L0-651Z" opacity=".5"/>')}</g>
  ${ring(765, ink, 6)}${ring(783, line, 5)}${ring(806, accent, 6, '68 37.5')}${ring(911, ink, 170)}
  ${ring(852, light, 4)}${ring(969, light, 4)}${ring(999, line, 6)}
  ${repeat(24, `<path d="M-108-922H-37L-16-943H16L37-922H108M-108-903H-37L-16-882H16L37-903H108" fill="none" stroke="${light}" stroke-width="5"/><path d="M-10-914L0-944L10-914L0-882Z" fill="${accent}"/><path d="M-102-995H74L51-982H-115Z" fill="${line}" opacity=".6"/>`)}
  <g transform="translate(-1024 -1024)"><rect width="270" height="270" fill="${ink}"/><path d="M0 15H122L107 25H0 M157 15H256L249 25H147Z" fill="${accent}"/><path d="M0 42H52L106 98H171L224 42H260" stroke="${dark}" stroke-width="9" fill="none"/></g>`
  const vector = `<svg viewBox="-1024 -1024 2048 2048" width="2048" height="2048" xmlns="http://www.w3.org/2000/svg">${body}</svg>`
  await sharp(Buffer.from(vector))
    .resize(1536)
    .removeAlpha()
    .webp({ quality: 89 })
    .toFile('public/art/' + id + '-mat.webp')
}
