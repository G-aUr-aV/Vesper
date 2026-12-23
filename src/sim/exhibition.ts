// A two-player input tape for the real match simulation. Each row uses
// the exact controls available to a player. No health, meter or pose edits.
import type { Input } from './fight.ts'
import type { Button, Identity } from './moves.ts'
export function billing(favorite: Identity): Identity {
  return favorite === 'rumi' || favorite === 'zuri'
    ? 'rumi'
    : favorite === 'veyra' || favorite === 'tara'
      ? 'veyra'
      : 'kaia'
}

export function tape(showcase = false, favorite: Identity = 'kaia') {
  type Side = 0 | 1
  const frames: Input[][] = Array.from({ length: showcase ? 1280 : 930 }, () =>
    [0, 1].map(() => ({ x: 0, z: 0, dash: false, block: false, buttons: [] })),
  )
  const move = (who: Side, start: number, end: number, x = 0, z = 0, block = false) => {
    for (let t = start; t <= end; t++) Object.assign(frames[t][who], { x: who ? -x : x, z, block })
  }
  const guard = (who: Side, start: number, end: number, down = false) =>
    move(who, start, end, 0, down ? -1 : 0, true)
  const hit = (who: Side, start: number, buttons: string, pace = 11) => {
    for (const [i, btn] of [...buttons].entries()) frames[start + pace * i][who].buttons.push(btn as Button)
  }
  const step = (who: Side, start: number, x = 1, z = 0) => {
    move(who, start, start + 5, x, z)
    frames[start][who].dash = true
  }
  const leap = (who: Side, t: number, x = 1, z = 0) => {
    move(who, t, t + 5, x, z)
    frames[t][who].jump = true
  }
  const launch = (who: Side, t: number) => {
    move(who, t, t + 1, 1)
    hit(who, t, 'B')
  }
  const l = 0,
    r = 1
  const chord = (side: Side, t: number, button: Button) => {
    guard(side, t, t + 2)
    hit(side, t, button)
  }
  // The same opening can lead to either ending. Every exchange, including
  // the meter earned for a cinematic, goes through normal fight inputs.
  if (showcase && (favorite === 'rumi' || favorite === 'zuri')) {
    // A stepped-back aerial link leads to a launcher. Rumi answers with a
    // parry, then reaches low as Zuri rises into Solar Spiral.
    move(l, 0, 14, 0.74, -0.49)
    move(r, 0, 16, 0.69, 0.51)
    hit(l, 16, 'AAC', 13)
    step(r, 82, -1, 0.37)
    move(l, 99, 124, 0.93)
    leap(r, 108, 1, -0.14)
    hit(r, 114, 'AD', 10)
    move(r, 151, 161, 0.72)
    hit(r, 163, 'ACD', 13)
    hit(r, 208, 'D')
    step(r, 258, -1, -0.45)
    move(l, 257, 290, 1, -0.2)
    launch(l, 292)
    hit(l, 305, 'A')
    move(r, 341, 356, 0.87)
    hit(r, 358, 'B')
    chord(l, 363, 'B')
    hit(l, 377, 'BAD', 13)
    move(l, 443, 456, 1)
    hit(l, 458, 'C')
    chord(r, 457, 'X')

    move(l, 593, 611, 1, -0.52)
    move(r, 593, 608, 0.39, 0.95)
    chord(l, 612, 'A')
    step(l, 671, -1, 0.3)
    move(r, 670, 690, 1)
    leap(r, 697, 0.8, 0.65)
    hit(r, 703, 'D')
    // Landing the extra straight puts Sugar Crash in knockout range.
    if (favorite === 'rumi') {
      move(l, 728, 754, 1)
      hit(l, 755, 'B')
    } else {
      guard(r, 743, 771)
      move(l, 738, 749, 0.88)
      hit(l, 749, 'A')
    }
    step(r, 777, -0.8, -0.45)
    move(l, 783, 820, 0.84, 0.74)
    move(r, 795, 821, 0.97, -0.23)
    hit(r, 822, 'A')
    chord(l, 822, 'X')
    // A narrow escape leaves Zuri with one chance for a wake-up roll.
    guard(r, 948, 954)
    frames[948][r].dash = true
    move(l, 975, 1010, 0.87, -0.56)
    move(r, 974, 1008, 0.96, 0.56)
    hit(l, 1017, 'D')
    hit(r, 1012, 'CD', 15)
    return frames
  }
  if (showcase && (favorite === 'veyra' || favorite === 'tara')) {
    // Veyra moves around the elbow, Tara forces the guard open, and the
    // perfect low block buys enough time to set up Temple Quake.
    move(r, 0, 15, 1, 0.44)
    move(l, 0, 14, 0.91, -0.44)
    hit(r, 17, 'BCB', 13)
    step(l, 82, 0.1, 0.93)
    hit(r, 81, 'B')
    hit(l, 102, 'BDA', 13)
    step(l, 179, -1, 0.6)
    move(r, 174, 206, 1, -0.51)
    leap(l, 209, 1)
    hit(l, 215, 'D')
    hit(l, 248, 'ABC', 14)
    move(r, 324, 350, 1)
    move(l, 324, 351, 0.51, 0.72)
    launch(r, 352)
    hit(r, 370, 'D')
    guard(l, 432, 498)
    move(r, 415, 435, 0.78, -0.55)
    hit(r, 441, 'X')
    move(r, 479, 500, 1)
    hit(r, 502, 'DB', 13)
    move(r, 579, 599, 0.74, -0.68)
    move(l, 579, 597, 0.69, 0.72)
    hit(l, 600, 'B')
    chord(r, 604, 'B')
    move(l, 634, 648, 1)
    chord(l, 650, 'A')
    move(l, 721, 753, 0.8, 0.55)
    move(r, 715, 753, 0.92, -0.61)
    hit(l, 754, 'C')
    guard(r, 762, 767, true)
    hit(l, 792, 'B')
    chord(r, 794, 'B')
    chord(r, 817, 'X')
    move(r, 967, 992, 1, 0.32)
    move(l, 971, 993, 0.91, -0.48)
    // A low gets past Glass reversal. A mid is caught on the last frame.
    hit(r, 995, favorite === 'tara' ? 'C' : 'B')
    chord(l, 993, 'X')
    return frames
  }
  // Draw out Elara's guard, jump her low counter, juggle off the launcher.
  move(l, 1, 15, 1, -0.22)
  move(r, 1, 14, 0.77, 0.32)
  hit(l, 17, 'AB')
  guard(r, 11, 50)
  hit(r, 60, 'C')
  leap(l, 58, 0.65, 0.28)
  hit(l, 65, 'D')
  launch(l, 103)
  hit(l, 120, 'D')
  // Turn the fight a quarter around the roof. Starfall leads into a low string.
  step(l, 174, -1)
  move(r, 173, 192, 0.56, -0.84)
  leap(r, 195, 1, 0.14)
  hit(r, 202, 'D')
  hit(r, 240, 'CDD')
  step(l, 310, -1, -0.7)
  move(r, 316, 338, 1, -0.15)
  hit(r, 340, 'D')
  step(l, 346, 0, -1)
  move(l, 365, 379, 1)
  hit(l, 382, 'ABD')
  move(r, 449, 467, 0.81, 0.6)
  launch(r, 470)
  leap(r, 489, 0.6)
  hit(r, 494, 'D')
  // Release both arts from neutral, using meter earned above.
  move(l, 539, 563, 1, -0.33)
  if (showcase) {
    // The last exchange is different in Watch demo. Keep the original
    // benchmark tape intact for comparable device measurements.
    hit(l, 563, 'B')
    chord(r, 569, 'B')
    chord(r, 592, 'X')
    guard(l, 744, 748)
    frames[744][l].dash = true
    move(r, 759, 787, 1, 0.43)
    move(l, 767, 787, 0.86, -0.6)
    hit(r, 790, 'D')
    chord(l, 796, 'B')
    chord(l, 820, 'A')
    move(l, 897, 913, 1)
    hit(l, 914, 'D')
    move(r, 970, 985, 1)
    chord(l, 994, 'X')
    if (favorite === 'elara') {
      chord(r, 1006, 'B')
      hit(r, 1026, 'DD', 16)
    }
    return frames
  }
  hit(l, 566, 'X')
  step(r, 630, 1)
  hit(r, 651, 'X')
  move(l, 709, 733, 0.6, 0.96)
  move(r, 708, 730, 0.42, -0.76)
  hit(l, 741, 'C')
  guard(r, 731, 770, true)
  hit(r, 785, 'B')
  step(l, 789, 0, 0.83)
  move(l, 807, 822, 1)
  hit(l, 825, 'AAB')
  hit(l, 869, 'A')
  hit(l, 881, 'D')
  return frames
}
