// Screen prints for the new uniforms. The same ink plates fit a jacket back,
// a championship belt and the two tapering woven panels on each leg.
const star = (x, y, radius, color) =>
  `<path transform="translate(${x},${y}) scale(${radius / 100})" fill="#${color}" d="M0-100 C12-23 21-16 76 0Q13 11 0 100Q-13 11-76 0Q-12-13 0-100Z"/>`
const repeat = (count, path) =>
  Array.from(
    { length: count },
    (_, i) => `<g transform="rotate(${(i * 360) / count} 256 256)">${path}</g>`,
  ).join('')

const rumi = {
  bg: 'dc1855',
  ink: '3b102b',
  trim: 'fff6da',
  accent: 'ff95be',
  crest: `<path fill="#fff6da" d="M256 465 L85 309 C-22 204 108 69 225 182L256 211 287 182C404 69 534 204 427 309Z"/>
  <path fill="#3b102b" d="M191 202C131 144 115 33 151 29Q199 20 226 181L273 181C298 62 390 12 407 51Q431 95 317 202Q421 307 314 360Q244 398 175 352Q95 296 191 202Z"/>
  <path fill="#ffdbdb" d="M161 46Q189 62 202 157Q171 120 161 46ZM302 158Q338 75 391 68Q370 117 302 158Z"/>
  <path fill="#fff6da" d="M167 230Q242 188 333 228Q381 318 254 360Q144 316 167 230Z"/>
  <path fill="#3b102b" d="M167 241L230 266Q228 294 207 283ZM330 238L271 266Q275 293 299 282Z"/>
  <path fill="#e52665" d="M248 297Q231 277 243 273L253 280Q269 264 269 282L253 303Z"/>
  ${star(75, 100, 62, 'ffeb74')}${star(436, 353, 69, 'ffeb74')}`,
  pattern:
    repeat(4, '<path d="M256 256L186-110L266-110Z" fill="#ff7fa5"/>') +
    Array.from(
      { length: 8 },
      (_, j) =>
        `<path transform="translate(${j * 64} 0)" fill="#${j % 2 ? 'fff5de' : '3b102b'}" d="M0 0H64V64H0ZM0 448H64V512H0Z"/>`,
    ).join('') +
    '<path fill="#fff5de" d="M300 70L104 276L229 276L177 438L417 202L287 202L355 70Z"/>',
}

const zuri = {
  bg: '00655d',
  ink: '0d202d',
  trim: 'f7ffca',
  accent: 'eeff35',
  crest: `<circle cx="256" cy="256" r="188" fill="#f9b539"/>
  ${repeat(16, '<path fill="#eeff35" d="M256 0L276 87L237 110Z"/>')}
  <path fill="#082435" d="M118 452C260 350 84 245 191 138Q265 60 362 135C422 148 475 225 455 316L432 280C362 248 301 306 242 254Q268 289 375 286Q345 388 118 452Z"/>
  <path fill="#fbffd5" d="M147 407Q216 316 181 249Q166 169 247 150Q321 139 344 148Q296 161 245 198Q193 235 283 341Z"/>
  <path fill="#ff7839" d="M268 222Q293 160 359 153Q443 178 439 256Q374 221 315 250Z"/>
  <path fill="#e8ff3f" d="M278 205Q332 126 410 200Q337 181 301 229Z"/>
  <circle cx="227" cy="196" r="30" fill="#082435"/><circle cx="232" cy="190" r="12" fill="#e8ff3f"/>`,
  pattern: `<path fill="#0dc090" d="M0 0H512V60L0 491ZM0 512L512 146V265Z"/>
  <path fill="#fbff8b" d="M256 479Q170 248 373 6L359 107L452 29L307 249L476 134L263 402Z"/>
  <path fill="#edff16" d="M207 396L47 165L188 254L42 47L142 97L161 0Q261 133 207 396Z"/>`,
}
const veyra = {
  bg: '261544',
  ink: '100f27',
  trim: 'fff2ff',
  accent: 'db64ff',
  crest: `<circle fill="none" stroke="#ffcb90" stroke-width="7" cx="256" cy="256" r="197"/>
  ${[-1, 1]
    .map(
      (d) => `<g transform="translate(256 238) scale(${d} 1)">
  <path fill="#df93ff" d="M0 0Q128-175 240-189C228-94 207-7 130 25C229 44 152 111 188 210Q85 169 0 37Z"/>
  <path fill="#6e42c8" d="M14 6Q137-150 217-161Q196-1 14 6ZM13 24Q141-1 141 109L163 174Z"/>
  <path fill="#130c2c" d="M21-1L203-145L109-50L165-59L76-18ZM36 34L134 111L93 59L130 69Z"/>
  ${star(170, -98, 35, 'fff5d9')}${star(103, 72, 29, 'fff5d9')}</g>`,
    )
    .join('')}
  ${star(256, 248, 131, 'ffdd93')}${star(256, 248, 85, 'fff6ff')}`,
  pattern: `${repeat(8, '<path fill="#9f46e4" d="M256 256Q16 125 256-168Q169 67 288 68Q192 74 256 256Z"/>')}
  ${star(256, 247, 197, 'e7b4ff')}${star(256, 247, 137, '3d1b6c')}${star(256, 247, 88, 'ffdc9d')}`,
}
const tara = {
  bg: 'a02819',
  ink: '301022',
  trim: 'ffde95',
  accent: 'ff9326',
  crest: `${repeat(12, '<path fill="#ff9e12" d="M256 256L227 118Q213 51 277 4Q242 76 296 118Z"/>')}
  <circle cx="256" cy="256" r="164" fill="#fece4c"/><circle cx="256" cy="256" r="150" fill="#6d1321"/>
  ${repeat(8, '<path fill="#ffefb6" d="M256 253Q184 197 256 73Q327 198 256 253Z"/><path fill="#ed4417" d="M256 253Q213 196 256 112Q303 200 256 253Z"/>')}
  <circle cx="256" cy="256" r="65" fill="#ffd25a"/><circle cx="256" cy="256" r="55" fill="#142f35"/>
  <path fill="#f54526" d="M256 195L290 253L256 319L222 253Z"/>`,
  pattern: `${repeat(4, '<path fill="#f47b12" d="M256 256C132 60 266 92 140-100Q333 58 256 256Z"/><path fill="#ffd97d" d="M256 256Q142 69 189 22Q179 149 256 256Z"/>')}
  ${repeat(8, '<path fill="#ffe091" d="M256 256Q175 165 256 97Q333 163 256 256Z"/><path fill="#8b101b" d="M256 256L233 153L256 127L279 153Z"/>')}
  ${star(256, 256, 122, 'ffad2b')}`,
}
export const prints = { rumi, zuri, veyra, tara }
export const print = (p, key) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 512 512">
   <rect width="512" height="512" fill="#${p.bg}"/>${p[key]}</svg>`,
  )
