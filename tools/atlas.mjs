// Each fighter needs one sampler. Pack the face projection, embroidery and
// strand field in the same layout as mesh.py. Only art inputs live in .studio.
import fs from 'node:fs'
import sharp from 'sharp'
import { print, prints } from './badges.mjs'
fs.mkdirSync('.temp', { recursive: true })
// Four painted locks for each character. Facets and ink are part of the
// atlas, so their cost stays fixed even while the springs are in motion.
const hair = async (warm) => {
  const colors = Array.isArray(warm)
    ? warm
    : warm
      ? [
          ['170e24', '351628', '622039', '9f3340', '682238', 'e96848'],
          ['190f21', '29132b', '48182c', '83334b', 'c72731', 'ff7553'],
          ['160e24', '221122', '361124', '653047', '461628', 'ec5b4c'],
          ['321222', '801633', 'c52636', 'f5553c', 'ff6e38', 'ffcf6b'],
        ]
      : [
          ['3e4169', 'a1b0e3', 'e5edff', 'ffffff', '7795d1', 'ddfdff'],
          ['39356c', '7d8ccb', 'd3d7fa', 'fffcff', '3870bd', 'b4ffff'],
          ['353866', '6876ad', 'a6b2e1', 'dfe4ff', '454c8f', 'e5eaff'],
          ['113373', '2455af', '3a96ed', '8ae9ff', '88f6ff', 'ffffff'],
        ]
  const locks = colors
    .map(([line, shadow, mid, bright, end, accent], i) => {
      const id = 'color' + i
      return `<g transform="translate(${i * 256})">
      <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">
      <stop stop-color="#${shadow}"/><stop offset=".29" stop-color="#${mid}"/>
      <stop offset=".57" stop-color="#${mid}"/><stop offset=".98" stop-color="#${end}"/></linearGradient></defs>
      <rect width="256" height="512" fill="url(#${id})"/>
      <path fill="#${shadow}" d="M0 0H66L48 35Q26 128 34 256L45 225Q25 351 102 512H0ZM205 0H256V512H218Q244 328 213 161L226 170Q210 92 205 0Z"/>
      <path fill="#${bright}" opacity=".88" transform="translate(0,${[0, 35, -31, 7][i]})"
        d="M32 158L67 145L58 156L105 137L100 146L189 137L175 145L218 151L172 154L154 180L163 153L98 175L109 163L53 177L56 167Z M47 184L74 182L52 189Z M184 167L208 162L183 178Z"/>
      <path fill="#${bright}" opacity=".56" d="M170 2Q138 69 151 207Q124 98 170 2ZM95 212Q59 379 168 512Q40 392 95 212Z"/>
      <path fill="#${accent}" opacity="${i === 3 ? 0.99 : 0.64}" d="M195 57Q184 81 194 114L190 108Q205 149 208 197Q212 137 195 57ZM44 234Q30 353 100 466Q24 361 44 234Z"/>
      <path fill="#${line}" opacity=".79" d="M0 0H31Q0 167 23 206Q10 371 70 512H0ZM232 0H256V512H219Q248 392 232 340L239 373Q248 150 232 0ZM79 0Q46 75 63 151Q52 78 94 0ZM161 454Q144 388 181 307Q153 380 161 454Z"/>
    </g>`
    })
    .join('')
  return sharp(
    Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="512">${locks}</svg>`),
  )
    .png()
    .toBuffer()
}
const tread = (warm) => {
  const line = warm.accent ? '#' + warm.accent : warm ? '#ff5341' : '#39c4ff'
  const mid = warm.ink ? '#' + warm.ink : warm ? '#733041' : '#333d72'
  const light = warm.trim ? '#' + warm.trim : warm ? '#ffb660' : '#bdefff'
  const grooves = Array.from({ length: 16 }, (_, i) => {
    const h = 28 + i * 29
    return `<path d="M12 ${h - 12} L116 ${h + 21} M244 ${h - 12} L140 ${h + 21}" stroke="${i % 5 === 0 ? line : mid}" stroke-width="18"/>`
  }).join('')
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="256" height="512" viewBox="0 0 256 512">
   <rect width="256" height="512" fill="#14132a"/>
   ${grooves}
   <g fill="#131029" stroke="${line}" stroke-width="7">
     <circle cx="128" cy="153" r="78"/>
     <circle cx="128" cy="153" r="56" stroke-width="5"/>
     <path d="M42 316L128 350L214 316V405L128 457L42 405Z"/>
   </g>
   <path d="M67 364L111 384L128 399L145 384L189 364L128 431Z M110 374L128 381L146 374L128 390Z" fill="${light}"/>
   <circle cx="128" cy="153" r="25" fill="${mid}"/>
 </svg>`)
}
const portraits = sharp('.studio/duo.png')
const silks = sharp('.studio/insignia.png')
const panel = async (image, left, top, w, h) =>
  image
    .clone()
    .extract({ left, top, width: w, height: h })
    .resize(1016, 1016, { fit: 'fill' })
    .extend({ top: 4, bottom: 4, left: 4, right: 4, extendWith: 'copy' })
    .png()
    .toBuffer()
for (const [i, id] of ['kaia', 'elara'].entries()) {
  const tiles = [
    { left: 0, top: 0, input: await panel(portraits, 887 * i, 0, 887, 887) },
    { left: 1024, top: 0, input: await panel(silks, 4, i * 627 + 4, 619, 619) },
    { left: 1024, top: 1024, input: await panel(silks, 631, i * 627 + 4, 619, 619) },
    { left: 0, top: 1024, input: await hair(i === 0) },
    { left: 704, top: 1536, input: tread(i === 0) },
  ]
  await sharp({ create: { width: 2048, height: 2048, channels: 3, background: '#ffffff' } })
    .composite(tiles)
    .jpeg({ quality: 92, chromaSubsampling: '4:4:4' })
    .toFile('.temp/' + id + '.jpg')
}

const tints = {
  rumi: [
    ['661538', 'c02556', 'ff749f', 'ffd8e4', 'f1326c', 'fff4ee'],
    ['4f142b', 'a61a48', 'f23a75', 'ffbfc8', 'cf2459', 'ffded3'],
    ['530e32', '9b1743', 'd12462', 'ff8da0', 'b91851', 'ffc385'],
    ['9b2943', 'fd7054', 'ffd994', 'ffffc6', 'f0546d', 'ffffff'],
  ],
  zuri: [
    ['110e1c', '251524', '3c2737', '965053', '251528', 'ffe493'],
    ['0f0c1b', '161225', '2b1c2a', '663749', '190f1b', 'af634f'],
    ['0d0b14', '0f0c1b', '1e1121', '4a2d38', '151222', 'bc734b'],
    ['153337', '006355', '16b989', 'e1ff85', 'e5ff3f', 'fffcbb'],
  ],
  veyra: [
    ['100922', '1a1230', '362253', '9257b5', '9f3be0', 'ff95f3'],
    ['100821', '201333', '301f46', '634390', '6634b5', 'de57ef'],
    ['0c0814', '140d24', '1c132e', '4e2f6a', '49227c', '9577f8'],
    ['290f38', '581780', 'ad51f5', 'ffbbec', 'f17dd8', 'fff5ff'],
  ],
  tara: [
    ['160e16', '221322', '361b2a', '874135', '9b2c24', 'ff8b43'],
    ['110c19', '17101b', '2b1922', '642639', '40152b', 'c55d32'],
    ['110b18', '150e18', '21151f', '4b2730', '2d131b', 'b1352c'],
    ['4f1918', 'a62719', 'dc4f14', 'ffc555', 'ff921f', 'ffc670'],
  ],
}
const challengers = sharp('.studio/challengers.png')
for (const [i, id] of Object.keys(tints).entries()) {
  await sharp({ create: { width: 2048, height: 2048, channels: 3, background: '#ffffff' } })
    .composite([
      {
        left: 0,
        top: 0,
        input: await panel(challengers, (i % 2) * 627 + 2, Math.floor(i / 2) * 627 + 2, 623, 623),
      },
      { left: 1024, top: 0, input: print(prints[id], 'crest') },
      { left: 1024, top: 1024, input: print(prints[id], 'pattern') },
      { left: 0, top: 1024, input: await hair(tints[id]) },
      { left: 704, top: 1536, input: tread(prints[id]) },
    ])
    .jpeg({ quality: 92, chromaSubsampling: '4:4:4' })
    .toFile('.temp/' + id + '.jpg')
}
