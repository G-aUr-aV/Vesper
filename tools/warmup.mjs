import { runStage } from './rehearsal.mjs'
import assert from 'node:assert/strict'
// Measure first entry into Practice and first hit independently of the loader.
// Durations are diagnostic only. Pipeline creation is the repeatable metric.
const api = process.argv.includes('gpu') ? 'gpu' : 'gl'
await runStage(
  async ({ c }) => {
    const samples = await c(async () => {
      const a = window.vesper
      const { backend } = a.stage.gl
      let pipelines = []
      const create = backend.createRenderPipeline
      backend.createRenderPipeline = function (...args) {
        const { object: o, material: m } = args[0]
        pipelines.push(
          [
            o.type,
            o.name || o.parent?.name || '',
            args[0].context.renderTarget?.texture.name || 'Main',
            m.opacity.toFixed(2),
          ].join('/'),
        )
        return create.apply(this, args)
      }
      a.start('lab')
      const step = async (name, ticks = 1) => {
        pipelines = []
        const start = performance.now()
        while (ticks > 0) {
          const n = Math.min(ticks, 6)
          a.tick(n / 60)
          ticks -= n
        }
        const submit = performance.now()
        await backend.device?.queue.onSubmittedWorkDone()
        return {
          name,
          programs: pipelines.length,
          details: pipelines.join(' '),
          submit: Math.round(submit - start),
          total: Math.round(performance.now() - start),
        }
      }
      const result = [await step('practice'), await step('steady')]
      a.controls.down('KeyL')
      result.push(await step('windup', 6), await step('impact', 18))
      return result
    })
    console.table(samples)
    if (!process.argv.includes('measure')) {
      for (const s of samples) assert.equal(s.programs, 0, s.name + ' had cold pipelines')
    }
  },
  { api, width: 640, height: 360, quality: 'balanced' },
)
