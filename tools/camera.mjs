import assert from 'node:assert/strict'
import { runStage } from './rehearsal.mjs'
await runStage(
  async ({ page, c, step, press, snap, resize }) => {
    await press('versus')
    await page.keyboard.press('Enter')
    const layout = async (angle) =>
      page.evaluate((t) => {
        const a = window.vesper,
          s = a.stage,
          g = a.session
        g.phase = 'fight'
        g.elapsed = 80
        const b = Math.PI * 0.5 - t
        for (const p of g.players) {
          p.x = -p.facing * 0.83 * Math.cos(t)
          p.z = -p.facing * 0.83 * Math.sin(t)
          p.yaw = b - Math.PI * p.side
          p.snapshot()
        }
        g.bearing = g.previousBearing = b
        s.snapFrame = true
        a.tick(0)
        const q = s.pair.map((actor) => actor.figure.position.clone().project(s.cam))
        // Independently recompute the expected palette through Three’s
        // full skinning path, including the mirrored second fighter.
        for (const { body, palette } of s.pair) {
          const sk = body.skeleton
          sk.update()
          const temp = body.bindMatrix.clone()
          const data = palette.value
          if (data.length !== sk.bones.length * 16) throw new Error('Missing uniform block')
          for (let i = 0; i < sk.bones.length; i++) {
            temp
              .fromArray(sk.boneMatrices, i * 16)
              .premultiply(body.bindMatrixInverse)
              .multiply(body.bindMatrix)
            const diff = Math.max(...temp.elements.map((v, k) => Math.abs(v - data[i * 16 + k])))
            if (!(diff < 0.00001)) throw new Error('Stale rig at angle ' + t + ' delta ' + diff)
          }
        }
        return q.map((v) => [v.x, v.y])
      }, angle)
    for (const i of [0, 1, 2, 3, 4, 5, 6, 7]) {
      const [p, q] = await layout((i * Math.PI) / 4)
      console.log('arc', i, +p[0].toFixed(2), +q[0].toFixed(2))
      assert.ok(p[0] < -0.24 && q[0] > 0.24)
      assert.ok(Math.abs(p[1] - q[1]) < 0.03)
      if (i % 2) await snap('orbit' + i)
    }
    await layout(0.65)
    for (const i of [0, 1]) {
      const facing = await page.evaluate((i) => {
        const app = window.vesper,
          s = app.stage,
          g = app.session
        for (const p of g.players) {
          p.wins = p.side === i ? 2 : 0
          p.health = p.side === i ? 550 : 0
          p.enter(p.health ? 'win' : 'fall')
          p.tick = 108
          p.snapshot()
        }
        g.phase = 'result'
        g.elapsed = 141
        g.result = i
        s.reset()
        app.dialog('result')
        s.draw(g, 1, 0.05)
        const who = s.pair[g.result]
        const head = who.bones.Head
        const face = who.figure.position.clone()
        const base = head.getWorldPosition(face.clone())
        head.localToWorld(face.set(0, 0, 1))
        return face.sub(base).normalize().dot(s.cam.position.clone().sub(base).normalize())
      }, i)
      await page.waitForTimeout(290)
      await snap('victory' + i)
      console.log('face', i, +facing.toFixed(2))
      assert.ok(facing > 0.89)
    }
    await resize(390, 844)
    await snap('win390')
  },
  { width: 1056, height: 594, api: 'gl', quality: 'ultra' },
)
