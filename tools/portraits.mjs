import { browserFor, serve } from './headless.mjs'
import { writeFileSync } from 'node:fs'
const { server, url } = await serve()
const browser = await browserFor()
try {
  writeFileSync('.temp/lib.ts', "export * from 'three/webgpu'")
  writeFileSync(
    '.temp/mug.html',
    '<!doctype html><link rel=icon href=data:,><canvas width=640 height=640></canvas>',
  )
  const page = await browser.newPage()
  page.on('pageerror', (e) => console.log(e.message.slice(0, 180)))
  page.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text().slice(0, 178))
  })
  await page.goto(url + '.temp/mug.html')
  const shots = await page.evaluate(async () => {
    const T = await import('/.temp/lib.ts')
    const { Animator, standing } = await import('/src/render/pose.ts')
    const { loadRole } = await import('/src/render/model.ts')
    document.head.innerHTML = '<base href="/">'
    const gl = new T.WebGPURenderer({
      canvas: document.querySelector('canvas'),
      forceWebGL: true,
      antialias: true,
      alpha: true,
    })
    gl.outputColorSpace = T.LinearSRGBColorSpace
    await gl.init()
    gl.setClearColor(0x000000, 0)
    gl.setSize(512, 512)
    const camera = new T.PerspectiveCamera(18, 1, 0.025, 12)
    camera.position.set(0, 1.48, 1.52)
    camera.lookAt(0, 1.492, 0)
    const s = new T.Scene()
    const out = []
    for (const id of ['kaia', 'elara']) {
      const actor = await loadRole(id)
      // The stills ship at full mesh detail, independent of the gameplay preset.
      actor.detail(2)
      const hero = actor.figure
      s.add(hero)
      hero.rotation.y = id === 'elara' ? 0.25 : 0.56
      hero.position.x = id === 'elara' ? 0.032 : -0.027
      new Animator(actor).apply(
        { ...standing(0.21), action: id === 'elara' ? 'show' : 'intro', turn: -2 },
        0.01,
        true,
      )
      gl.render(s, camera)
      gl.render(s, camera)
      out.push(gl.domElement.toDataURL())
      s.remove(hero)
    }
    return out
  })
  for (const [i, shot] of shots.entries()) {
    writeFileSync(
      'public/art/' + (i === 0 ? 'kaia' : 'elara') + '.png',
      Buffer.from(shot.split(',')[1], 'base64'),
    )
  }
} finally {
  await browser.close()
  await server.close()
}
