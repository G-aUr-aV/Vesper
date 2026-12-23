// A two-player input tape for the real match simulation. Each row uses
// the exact controls available to a player. No health, meter or pose edits.
import type { Input } from './fight.ts'
import type { Button } from './moves.ts'
export function tape(showcase = false) {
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
    const chord = (side: Side, t: number, button: Button) => {
      guard(side, t, t + 2)
      hit(side, t, button)
    }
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
