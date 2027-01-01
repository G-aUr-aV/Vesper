// Paint what hangs and floats around the ring of each arena, in ink and flat
// tones like the fighters. `src/render/trimmings.ts` holds the plan of every
// sheet and says where the pieces go.
// Run: node tools/trimmings.mjs
import sharp from 'sharp'
import { sheets, sheetSize } from '../src/render/trimmings.ts'

const ink = '#241238'
let ids = 0
/** A picture in its own space, put at its place on the sheet. */
const at = ([x, y, w, h], wide, high, body) =>
  `<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="0 0 ${wide} ${high}" preserveAspectRatio="none">${body}</svg>`
const fall = (stops, [x1, y1, x2, y2] = [0, 0, 0, 1]) => {
  const id = 'g' + ids++
  const tones = stops.map(([t, c, o = 1]) => `<stop offset="${t}" stop-color="${c}" stop-opacity="${o}"/>`)
  return [
    `url(#${id})`,
    `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${tones.join('')}</linearGradient>`,
  ]
}
const burn = (stops, [cx, cy, r] = [0.5, 0.5, 0.6]) => {
  const id = 'g' + ids++
  const tones = stops.map(([t, c, o = 1]) => `<stop offset="${t}" stop-color="${c}" stop-opacity="${o}"/>`)
  return [
    `url(#${id})`,
    `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}">${tones.join('')}</radialGradient>`,
  ]
}
const line = (d, w, color = ink, more = '') =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`
const fill = (d, color, more = '') => `<path d="${d}" fill="${color}" ${more}/>`
/** Anything drawn only inside an outline. */
const inside = (d, body) => {
  const id = 'c' + ids++
  return `<clipPath id="${id}"><path d="${d}"/></clipPath><g clip-path="url(#${id})">${body}</g>`
}

// A post seen square on: lit from one side, with a cap and rings of brass.
function pole(rect, [dark, body, light], cap) {
  const [side, tone] = fall(
    [
      [0, dark],
      [0.28, dark],
      [0.3, body],
      [0.7, body],
      [0.72, light],
      [0.88, light],
      [0.9, body],
    ],
    [0, 0, 1, 0],
  )
  const ring = (y) =>
    `<rect x="6" y="${y}" width="28" height="9" rx="3" fill="${cap}" stroke="${ink}" stroke-width="2.5"/>`
  return at(
    rect,
    40,
    512,
    `${tone}<rect x="11" y="16" width="18" height="520" fill="${side}" stroke="${ink}" stroke-width="3"/>
     ${[46, 150, 330].map(ring).join('')}
     <circle cx="20" cy="15" r="11" fill="${cap}" stroke="${ink}" stroke-width="3"/><circle cx="23" cy="11" r="3.4" fill="#fff" opacity=".75"/>`,
  )
}
const cord = ([x, y, w, h], dark, light) =>
  `<rect x="${x}" y="${y - 2}" width="${w}" height="${h + 4}" fill="${dark}"/><rect x="${x}" y="${y + 2}" width="${w}" height="3" fill="${light}"/>`

function bulb(rect, [hot, warm, rim]) {
  const glass = 'M32 34 C14 40 10 58 18 74 C23 84 41 84 46 74 C54 58 50 40 32 34Z'
  const [glow, tone] = burn(
    [
      [0, '#ffffff'],
      [0.42, hot],
      [0.8, warm],
      [1, rim],
    ],
    [0.5, 0.56, 0.56],
  )
  return at(
    rect,
    64,
    96,
    `${tone}${line('M32 2 V14', 5)}${fill(glass, glow, `stroke="${ink}" stroke-width="3"`)}
     ${line('M24 60 L28 50 L32 60 L36 50 L40 60', 2.4, rim)}
     <path d="M23 14 H41 L43 37 C38 41 26 41 21 37Z" fill="#4a3352" stroke="${ink}" stroke-width="3"/>
     ${line('M24 22 H40 M23 29 H41', 2, '#8d6d92')}`,
  )
}
// Ribbed paper over a flame: the widest ribs bow the most.
function paper(rect, wide, high, shape, [top, mid, low, rib], extra = '', light = [0.5, 0.66, 0.62]) {
  const [glow, tone] = burn(
    [
      [0, '#fffbe0'],
      [0.3, low],
      [0.68, mid],
      [1, top],
    ],
    light,
  )
  const ribs = []
  for (let i = 1; i < 9; i++) {
    const t = i / 9,
      y = high * t
    ribs.push(line(`M0 ${y} Q${wide / 2} ${y + 13 * (t - 0.28)} ${wide} ${y}`, 2.2, rib, 'opacity=".62"'))
  }
  // A cooler edge away from the fire, and a sheen on the other side.
  const shade = `<rect x="0" y="0" width="${wide * 0.13}" height="${high}" fill="${rib}" opacity=".3"/>
    <rect x="${wide * 0.86}" y="0" width="${wide * 0.05}" height="${high}" fill="#fff4cf" opacity=".5"/>`
  return at(
    rect,
    wide,
    high,
    `${tone}${inside(shape, `<rect width="${wide}" height="${high}" fill="${glow}"/>${ribs.join('')}${shade}${extra}`)}
     ${line(shape, 4.5)}`,
  )
}
const blossom = (x, y, r, color, opacity = 0.9) => {
  const petals = [0, 72, 144, 216, 288]
    .map(
      (a) =>
        `<path d="M0 0 C${-r * 0.5} ${-r * 0.35} ${-r * 0.5} ${-r * 0.95} ${-r * 0.13} ${-r} L0 ${-r * 0.84} L${r * 0.13} ${-r} C${r * 0.5} ${-r * 0.95} ${r * 0.5} ${-r * 0.35} 0 0Z" transform="rotate(${a})"/>`,
    )
    .join('')
  return `<g transform="translate(${x} ${y})" fill="${color}" opacity="${opacity}">${petals}</g>`
}

const art = {}
{
  const s = sheets.panorama
  art.panorama = [
    bulb(s.warm, ['#ffe9a0', '#ffb347', '#e8662e']),
    bulb(s.rose, ['#ffd6e6', '#ff7fae', '#c93a7c']),
    paper(
      s.paper,
      112,
      144,
      'M38 16 H74 C104 34 108 92 78 122 H34 C4 92 8 34 38 16Z',
      ['#b3203f', '#f0533f', '#ffc05a', '#7c1233'],
      blossom(56, 68, 25, '#fff0cf'),
    ).replace(
      '</svg>',
      `${line('M56 0 V12', 4)}<rect x="34" y="9" width="44" height="11" rx="2" fill="#3a2140" stroke="${ink}" stroke-width="3"/>
       <rect x="32" y="119" width="48" height="10" rx="2" fill="#3a2140" stroke="${ink}" stroke-width="3"/>${line('M56 130 V143', 5, '#f0533f')}</svg>`,
    ),
    cord(s.rope, '#2b1838', '#6c4a72'),
    pole(s.pole, ['#33204a', '#5b3a66', '#ffa66e'], '#e9a24c'),
  ]
}
{
  const s = sheets.shrine
  // Each floats over its own fire, so the foot is the brightest part.
  const fire = (x, y, w) =>
    `<path d="M${x - w} ${y} C${x - w * 0.7} ${y - w * 0.9} ${x - w * 0.15} ${y - w * 0.8} ${x} ${y - w * 2} C${x + w * 0.25} ${y - w * 0.9} ${x + w * 0.8} ${y - w * 0.8} ${x + w} ${y}Z" fill="#fffef0"/>`
  const foot = (x0, x1, y) =>
    `<rect x="${x0}" y="${y}" width="${x1 - x0}" height="9" rx="3" fill="#6a2d3c" stroke="${ink}" stroke-width="3.5"/>`
  art.shrine = [
    paper(
      s.tall,
      168,
      232,
      'M84 8 C132 8 156 30 153 62 C150 120 138 170 128 212 H40 C30 170 18 120 15 62 C12 30 36 8 84 8Z',
      ['#8f2f6e', '#ef6a4a', '#ffd268', '#8a2b4a'],
      fire(84, 214, 20),
      [0.5, 0.86, 0.9],
    ).replace('</svg>', foot(37, 131, 210) + '</svg>'),
    paper(
      s.round,
      168,
      200,
      'M84 6 C150 10 164 70 152 112 C146 142 128 166 120 182 H48 C40 166 22 142 16 112 C4 70 18 10 84 6Z',
      ['#a8346a', '#ff8657', '#ffe08a', '#8f2d55'],
      blossom(84, 84, 36, '#fff3da', 0.82) + fire(84, 184, 17),
      [0.5, 0.84, 0.88],
    ).replace('</svg>', foot(45, 123, 180) + '</svg>'),
    paper(
      s.box,
      152,
      208,
      'M26 20 L76 6 L126 20 L136 190 H16Z',
      ['#7a3186', '#e8688a', '#ffd48a', '#5f2470'],
      `${line('M52 8 L46 192 M100 8 L106 192', 5, '#5f2470', 'opacity=".85"')}${fire(76, 192, 17)}`,
      [0.5, 0.84, 0.86],
    ).replace('</svg>', foot(12, 140, 188) + '</svg>'),
    paper(
      s.bud,
      120,
      150,
      'M60 5 C104 14 112 62 98 98 C92 114 84 126 82 136 H38 C36 126 28 114 22 98 C8 62 16 14 60 5Z',
      ['#8a2b6a', '#f27a52', '#ffe394', '#7c2550'],
      fire(60, 138, 13),
      [0.5, 0.86, 0.9],
    ).replace('</svg>', foot(34, 86, 134) + '</svg>'),
  ]
}
{
  const s = sheets.neon
  // A carp of cloth. Her mouth is a hoop on the pole and her tail flies free.
  const body =
    'M12 30 C60 14 150 14 232 26 C296 35 334 44 362 50 L432 10 C424 34 418 50 416 64 C418 78 424 94 432 118 L362 78 C334 84 296 93 232 102 C150 114 60 114 12 98 C5 78 5 50 12 30Z'
  const koi = (rect, [dark, mid, light, glow]) => {
    const [side, tone] = fall([
      [0, light],
      [0.34, mid],
      [0.72, mid],
      [1, dark],
    ])
    const scales = []
    for (let i = 0; i < 11; i++)
      for (let j = -1; j < 5; j++) {
        const x = 118 + i * 23,
          y = 24 + j * 22 + (i % 2) * 11
        scales.push(
          `<path d="M${x} ${y - 11} C${x + 17} ${y - 9} ${x + 17} ${y + 9} ${x} ${y + 11}" fill="${(i + j) % 3 ? 'none' : light}" fill-opacity=".34" stroke="${glow}" stroke-width="2.6" opacity="${1 - i * 0.05}"/>`,
        )
      }
    return at(
      rect,
      440,
      128,
      `${tone}${inside(
        body,
        `<rect width="440" height="128" fill="${side}"/>${scales.join('')}
         <path d="M0 0 H104 C84 40 84 88 104 128 H0Z" fill="${light}"/>
         <path d="M0 74 H104 C90 92 92 110 104 128 H0Z" fill="${mid}" opacity=".55"/>
         ${line('M104 4 C84 40 84 88 104 124', 5, dark)}
         ${line('M372 42 L430 16 M368 56 L418 46 M368 72 L418 82 M372 86 L430 112', 3, glow, 'opacity=".9"')}
         <rect y="100" width="440" height="28" fill="${dark}" opacity=".45"/>
         <path d="M150 98 C186 92 214 106 236 126 H150Z" fill="${glow}" opacity=".8"/>
         <path d="M168 24 C204 34 232 24 256 4 H168Z" fill="${glow}" opacity=".8"/>`,
      )}
       <circle cx="58" cy="52" r="20" fill="#fff" stroke="${ink}" stroke-width="4"/><circle cx="55" cy="52" r="10" fill="${ink}"/><circle cx="51" cy="47" r="3.6" fill="#fff"/>
       ${line(body, 5)}<ellipse cx="13" cy="64" rx="8" ry="35" fill="${ink}" stroke="${glow}" stroke-width="3"/>`,
    )
  }
  art.neon = [
    koi(s.rose, ['#8f1766', '#f2388f', '#ffc2dc', '#ffe3f1']),
    koi(s.aqua, ['#0d4f8a', '#16a8d8', '#b9f4ff', '#e0fdff']),
    koi(s.gold, ['#a83c1c', '#ff9a2e', '#ffe6a3', '#fff6d8']),
    pole(s.pole, ['#10163f', '#27366f', '#35c8e8'], '#ff4f9d'),
  ]
}
{
  const s = sheets.summit
  // Five colours for sky, air, fire, water and earth, with a printed sign.
  const flag = (rect, [dark, mid, light], sign) => {
    const cloth = 'M6 6 H90 L88 108 L78 113 L67 107 L56 114 L46 107 L35 114 L24 108 L13 113 L8 107Z'
    const [side, tone] = fall([
      [0, light],
      [0.22, mid],
      [0.8, mid],
      [1, dark],
    ])
    return at(
      rect,
      96,
      120,
      `${tone}${fill(cloth, side)}${inside(cloth, `<path d="M6 0 H20 L28 120 H6Z" fill="${dark}" opacity=".35"/><path d="M64 0 H74 L66 120 H56Z" fill="${light}" opacity=".5"/>`)}
       <rect x="19" y="24" width="58" height="66" fill="none" stroke="${dark}" stroke-width="3"/>${sign(dark)}${line(cloth, 4.5)}${line('M4 7 H92', 7)}`,
    )
  }
  const signs = {
    wind: (c) =>
      line('M28 48 C40 40 52 56 68 46 M28 60 C40 52 52 68 68 58 M28 72 C40 64 52 80 68 70', 4.5, c),
    sun: (c) =>
      `<circle cx="48" cy="57" r="11" fill="${c}"/>${line('M48 34 V40 M48 74 V80 M25 57 H31 M65 57 H71 M32 41 L36 45 M60 69 L64 73 M64 41 L60 45 M36 69 L32 73', 4, c)}`,
    peak: (c) => fill('M25 80 L42 42 L51 58 L57 48 L71 80Z', c),
    knot: (c) => line('M34 57 L48 42 L62 57 L48 72Z M34 42 L62 72 M62 42 L34 72', 4.5, c),
    wave: (c) => line('M27 70 C27 44 54 38 58 54 C59 62 49 64 48 57 M27 78 H70', 4.5, c),
  }
  art.summit = [
    flag(s.blue, ['#173b94', '#2f74dd', '#8ecbff'], signs.wind),
    flag(s.white, ['#8b9cc4', '#eef4ff', '#ffffff'], signs.peak),
    flag(s.red, ['#9c1730', '#e63b45', '#ff9f8f'], signs.sun),
    flag(s.green, ['#0f6a52', '#25b07b', '#9df0bd'], signs.wave),
    flag(s.yellow, ['#b9701a', '#ffc637', '#fff0a6'], signs.knot),
    cord(s.rope, '#4a2b3c', '#c89a7c'),
    pole(s.pole, ['#5a2030', '#a83a3c', '#ff9c74'], '#f2c25a'),
  ]
}
{
  const s = sheets.tide
  const flame = (rect, w, h) => {
    const big =
      'M64 196 C22 196 6 160 18 124 C26 100 42 92 42 62 C56 72 58 84 58 96 C72 76 76 44 66 8 C98 34 116 82 110 104 C118 100 120 92 120 84 C132 138 110 196 64 196Z'
    const mid =
      'M64 194 C36 194 26 168 34 144 C40 126 52 122 54 104 C64 112 64 122 64 130 C76 114 78 92 74 70 C94 94 102 128 98 150 C94 178 84 194 64 194Z'
    const core =
      'M64 194 C48 194 42 178 48 162 C52 150 62 144 64 126 C74 142 82 156 80 172 C78 186 74 194 64 194Z'
    const [outer, a] = fall([
      [0, '#ff5a3c', 0.75],
      [0.45, '#ff6a2c'],
      [1, '#ffa03c'],
    ])
    return at(rect, 128, 200, `${a}${fill(big, outer)}${fill(mid, '#ffc247')}${fill(core, '#fffbe2')}`)
  }
  const bamboo = () => {
    const [side, tone] = fall(
      [
        [0, '#6a3416'],
        [0.3, '#6a3416'],
        [0.32, '#b9692c'],
        [0.68, '#b9692c'],
        [0.7, '#ffc069'],
        [0.86, '#ffc069'],
        [0.88, '#b9692c'],
      ],
      [0, 0, 1, 0],
    )
    const knots = [150, 236, 322, 408]
      .map(
        (y) =>
          `<path d="M19 ${y} H45 V${y + 7} H19Z" fill="#8a4a1e" stroke="${ink}" stroke-width="2.5"/>${line(`M26 ${y + 20} V${y + 46}`, 2, '#6a3416', 'opacity=".7"')}`,
      )
      .join('')
    const basket = 'M8 20 C10 12 54 12 56 20 L45 84 C40 92 24 92 19 84Z'
    return at(
      s.torch,
      64,
      512,
      `${tone}<rect x="21" y="70" width="22" height="460" fill="${side}" stroke="${ink}" stroke-width="3"/>${knots}
       ${inside(basket, `<rect width="64" height="100" fill="#7a3c1c"/><path d="M34 0 H64 V100 H40Z" fill="#c9742f"/>${line('M0 34 L64 62 M0 56 L64 86 M64 34 L0 62 M64 56 L0 86', 3, '#4d2012')}<path d="M0 8 H64 V26 C44 32 20 32 0 26Z" fill="#ffce62"/>`)}
       ${line(basket, 4)}${line('M17 88 C26 94 38 94 47 88 M18 96 C26 102 38 102 46 96', 4, '#ffe0a0')}`,
    )
  }
  const gull = () => {
    const wings =
      'M108 46 C98 30 74 12 44 14 C26 15 12 24 2 38 C22 30 40 30 54 36 C74 44 90 56 101 64 C104 74 112 74 115 64 C126 56 142 44 162 36 C176 30 194 30 214 38 C204 24 190 15 172 14 C142 12 118 30 108 46Z'
    const [side, tone] = fall([
      [0, '#ffffff'],
      [0.5, '#fff1de'],
      [1, '#e39a78'],
    ])
    return at(
      s.gull,
      216,
      84,
      `${tone}${fill(wings, side)}${inside(wings, `<path d="M0 0 H30 C22 30 12 40 0 44Z M216 0 H186 C194 30 204 40 216 44Z" fill="#5b3a55"/><path d="M54 40 C74 46 90 58 108 74 C126 58 142 46 162 40 L150 84 H66Z" fill="#c97f72" opacity=".55"/>`)}${line(wings, 3.5, '#4a2946')}<path d="M104 60 L108 72 L112 60Z" fill="#ffa03c" stroke="#4a2946" stroke-width="2"/>`,
    )
  }
  art.tide = [flame(s.flame), flame(s.lick), bamboo(), gull()]
}
{
  const s = sheets.evenfall
  // A splinter of evening: each face of it holds another hour of the sky.
  const shard = (rect, w, h, faces) => {
    const body = faces
      .map(([d, a, b]) => {
        const [tint, tone] = fall([
          [0, a],
          [1, b],
        ])
        return tone + fill(d, tint, `stroke="${a}" stroke-width="1"`)
      })
      .join('')
    const edges = faces.map(([d]) => line(d, 2.6, '#fff0fb', 'opacity=".85"')).join('')
    return at(rect, w, h, body + edges)
  }
  art.evenfall = [
    shard(s.long, 112, 320, [
      ['M58 6 L94 96 L60 314 L50 120Z', '#ffd3ec', '#b04ad8'],
      ['M58 6 L50 120 L60 314 L18 132Z', '#8a5cf0', '#3a1c8a'],
      ['M58 6 L18 132 L50 120Z', '#fff2fa', '#ff9ad2'],
    ]),
    shard(s.wide, 168, 250, [
      ['M90 6 L156 84 L104 128Z', '#fff4fb', '#ffb0dc'],
      ['M156 84 L112 244 L104 128Z', '#ff9ad6', '#7a35c8'],
      ['M104 128 L112 244 L34 160Z', '#6a45e0', '#2c1878'],
      ['M90 6 L104 128 L34 160 L10 70Z', '#b887ff', '#5a34c8'],
    ]),
    shard(s.chip, 100, 150, [
      ['M56 4 L94 62 L52 84Z', '#fff4fb', '#ffc0e4'],
      ['M94 62 L50 146 L52 84Z', '#ff8fd0', '#6a30c0'],
      ['M56 4 L52 84 L50 146 L6 70Z', '#9a74ff', '#3c2298'],
    ]),
    at(
      s.star,
      100,
      100,
      (() => {
        const [glow, tone] = burn(
          [
            [0, '#ffffff'],
            [0.3, '#ffe9f8'],
            [1, '#ffb7ea', 0],
          ],
          [0.5, 0.5, 0.5],
        )
        return `${tone}${fill('M50 0 C52 38 62 48 100 50 C62 52 52 62 50 100 C48 62 38 52 0 50 C38 48 48 38 50 0Z', glow)}<circle cx="50" cy="50" r="6" fill="#fff"/>`
      })(),
    ),
  ]
}

for (const [venue, pieces] of Object.entries(art)) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${sheetSize}" height="${sheetSize}">${pieces.join('')}</svg>`
  // The colour runs on under the clear parts, so that no dark line shows round
  // a piece when it is drawn small.
  const { data, info } = await sharp(Buffer.from(svg), { density: 72 })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  const n = info.width
  for (let pass = 0; pass < 10; pass++) {
    const seen = Buffer.from(data)
    for (let i = 0; i < n * n; i++) {
      if (seen[i * 4 + 3] > 0 || seen[i * 4] + seen[i * 4 + 1] + seen[i * 4 + 2] > 0) continue
      let [r, g, b, k] = [0, 0, 0, 0]
      for (const j of [i - 1, i + 1, i - n, i + n]) {
        if (j < 0 || j >= n * n) continue
        const sum = seen[j * 4] + seen[j * 4 + 1] + seen[j * 4 + 2]
        if (!sum) continue
        r += seen[j * 4]
        g += seen[j * 4 + 1]
        b += seen[j * 4 + 2]
        k++
      }
      if (k) data.set([r / k, g / k, b / k], i * 4)
    }
  }
  const file = `public/art/${venue}-trim.webp`
  const { size } = await sharp(data, { raw: info })
    .webp({ quality: 86, alphaQuality: 90, effort: 6, exact: true })
    .toFile(file)
  console.log(file.padEnd(36), (size / 1024).toFixed(1) + ' KB')
}
