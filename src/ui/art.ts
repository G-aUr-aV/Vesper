export const emblem = `<svg viewBox="-170 -100 340 212" aria-hidden="true" fill="currentColor">
 <path d="M-169 -82L-71 -53L0 22L72 -53L169 -82L0 103Z M-81 -90L0 -61L81 -90L0 0Z"/></svg>`
// Original, clipped letterforms. The breaks mirror the diagonal cuts in the HUD.
// Each is a path in a box 636 by 116, leaning 12 degrees from (23, 4).
export const letters = [
  'M-2 0H30L50 71L72 0H106L62 106H30Z',
  'M110 0H204L195 23H139V42H193L184 64H139V83H199L189 106H110Z',
  'M222 0H307L298 23H235V41H286L302 56V90L286 106H201L210 83H272V64H222L205 49V16Z',
  'M314 0H395L410 15V57L392 74H344V106H314ZM344 23V51H378L381 48V26L378 23Z',
  'M421 0H512L504 23H450V42H502L494 64H450V83H506L497 106H421Z',
  'M519 0H593L610 17V52L595 67H583L607 106H573L551 68H548V106H519ZM548 23V46H578L581 43V26L578 23Z',
]
export const wordmark = `<svg viewBox="0 0 636 116" aria-hidden="true" class="wordmark" fill="currentColor">
<g transform="translate(23,4) skewX(-12)" fill-rule="evenodd">
${letters.map((d) => `<path d="${d}"/>`).join('\n')}
</g></svg>`
const marks = {
  copy: '<rect x="8" y="8" width="13" height="13" rx="1"/><path d="M16 5V3H3V16H5"/>',
  cup: '<path d="M6 4h12v5a6 6 0 0 1-12 0zM6 6H2q0 7 6 7m10-7h4q0 7-6 7M12 15v5M7 21h10"/>',
  world:
    '<circle cx="12" cy="12" r="9.5"/><ellipse cx="12" cy="12" rx="4.5" ry="9.5"/><path d="M3 12h18M5 6q7 3 14 0M5 18q7-3 14 0"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/>',
  wardrobe: '<path d="M8 3 2 7l3 5 2-2v11h10V10l2 2 3-5-6-4q-4 6-8 0Z"/>',
  vista: '<path d="m2 19 7-11 4 6 3-4 6 9ZM8 12l2 1 1-2"/><circle cx="16" cy="5" r="2"/>',
  pause: '<path stroke-width="4" d="M8 5V19M16 5V19"/>',
  sound: '<path d="M4 9h3l5-4v14l-5-4H4zM15.2 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  mute: '<path d="M3 9h3l5-4v14l-5-4H3zM16 9l5 6m0-6-5 6"/>',
  settings:
    '<circle cx="12" cy="12" r="3.5"/><path d="m9 4 1-2h4l1 2 2 1 2-.2 2 3.6-1.3 2v2.9l1.3 2-2 3.6-2-.1-2 1.1-1 2.1h-4l-1-2.1-2-1.1-2 .1L3 15.3l1.3-2v-2.9L3 8.4l2-3.6L7 5z"/>',
  full: '<path d="M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6"/>',
  small: '<path d="M4 10h6V4m4 0v6h6m0 4h-6v6m-4 0v-6H4"/>',
  back: '<path d="m14 5-7 7 7 7"/>',
  right: '<path d="m9 5 7 7-7 7"/>',
  next: '<path stroke-width="3" d="m3 5 7 7-7 7m10-14 7 7-7 7"/>',
  close: '<path d="m5 5 14 14m-14 0L19 5"/>',
  reload: '<path d="M4 10a8 8 0 1 1 2 8M4 4v6h6"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11V17M12 7v.5"/>',
  orbit: '<path d="M8 7C4 8 2 10 2 12s4 5 10 5 10-2 10-5c0-2-2-4-6-5M9 13l4 4-4 3"/>',
  pin: '<path d="M12 21S5 14 5 9a7 7 0 1 1 14 0c0 5-7 12-7 12Z"/><circle cx="12" cy="9" r="2.45"/>',
  guard: '<path d="M12 3 4 6v5c0 4 3 8 8 10 5-2 8-6 8-10V6ZM12 8v8"/>',
  star: '<path fill="currentColor" d="m12 3 2.7 5.8 6.3.7-4.7 4.3 1.3 6.2-5.6-3.1L6.4 20l1.3-6.2L3 9.5l6.3-.7Z"/>',
  guide: '<path d="M12 6C10 4 5 4 2 5v14c3-1 8-1 10 1 2-2 7-2 10-1V5c-3-1-8-1-10 1Zm0 0v14"/>',
  check: '<path stroke-width="3" d="m4 11 6 6L21 5"/>',
  play: '<path fill="currentColor" stroke="none" d="M5 3L21 12L5 21Z"/>',
  ahead:
    '<path fill="currentColor" stroke="none" d="M4 4L16 12L4 20Z"/><path stroke-width="3" d="M20 5V19"/>',
  behind:
    '<path fill="currentColor" stroke="none" d="M20 4L8 12L20 20Z"/><path stroke-width="3" d="M4 5V19"/>',
  frameOn: '<path d="M4 5V19"/><path fill="currentColor" d="M10 6L19 12L10 18Z"/>',
  frameBack: '<path d="M20 5V19"/><path fill="currentColor" d="M14 6L5 12L14 18Z"/>',
  camera: '<path d="M3 7h4l2-3h6l2 3h4v13H3Z"/><circle cx="12" cy="13" r="4"/>',
  film: '<path d="M2 6h13v12H2ZM15 11l7-4v10l-7-4"/>',
  stop: '<path fill="currentColor" stroke="none" d="M5 5h14v14H5Z"/>',
  reel: '<path d="M3 4h18v16H3ZM8 4v16M16 4v16M3 9h5M3 15h5M16 9h5M16 15h5"/>',
  save: '<path d="M12 3v12m-5-5 5 5 5-5M4 20h16"/>',
  share: '<path d="M12 15V3m-5 5 5-5 5 5M5 12v9h14v-9"/>',
  people:
    '<circle cx="9" cy="7" r="3.4"/><path d="M2 20v-2c0-3 3-5 7-5s7 2 7 5v2M15 4a3.6 3.6 0 0 1 0 7m3 3c2 1 4 2 4 6"/>',
  practice:
    '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2"/><path d="M12 1v5M1 12h5m12 0h5M12 18v5"/>',
  switch: '<path d="M2 8h18l-4-4M22 16H4l4 4"/>',
  control:
    '<path d="M6 5h12c2 0 3 4 4 10 .5 4-1 6-4 4l-3-3H9l-3 3c-3 2-4.5 0-4-4C3 9 4 5 6 5Z"/><path d="M8 9v5m-2.5-2.5h5M16 10v.2M18 12v.2"/>',
}
export type Icon = keyof typeof marks
export const icon = (id: Icon) =>
  `<svg class="i" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2">${marks[id]}</svg>`
export const square = (name: string, label: string, id: Icon) =>
  `<button class="sq" data-do="${name}" title="${label}" aria-label="${label}">${icon(id)}</button>`
export const item = (id: string, label: string, options = '') =>
  `<button class="menu-item" data-do="${id}"><span>${label}</span>${options || icon('right')}</button>`
