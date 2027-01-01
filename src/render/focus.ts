import * as T from 'three/webgpu'
import { float, Fn, texture, uniform, uv, vec2, vec3, vec4 } from 'three/tsl'

// A lens that looks at two people a few steps away can't hold a skyline sharp
// behind them. Each painting is seen through that lens twice while its arena
// loads, a little out of focus for a fight and far out of it for a close-up, so
// that no frame ever has to blur anything.
const golden = Math.PI * (3 - Math.sqrt(5))
const lens = (source: T.Texture, count: number, radius: T.Node<'vec2'>, spark: number, level: number) => {
  const material = new T.NodeMaterial()
  const map = texture(source)
  material.fragmentNode = Fn(() => {
    const at = uv().toVar()
    const sum = vec4(0).toVar()
    for (let i = 0; i < count; i++) {
      // Even spacing over a disc, so that a lamp becomes a disc of light.
      const r = Math.sqrt((i + 0.5) / count),
        a = i * golden
      const c = map
        .sample(at.add(radius.mul(vec2(Math.cos(a) * r, Math.sin(a) * r))))
        .level(float(level))
        .rgb.toVar()
      // Lamps are far brighter than paint can say. Let them win.
      const k = c
        .dot(vec3(0.3, 0.5, 0.2))
        .pow(6)
        .mul(spark)
        .add(1)
      sum.addAssign(vec4(c.mul(k), k))
    }
    return vec4(sum.rgb.div(sum.a), 1)
  })()
  material.depthTest = material.depthWrite = false
  return { quad: new T.QuadMesh(material), map }
}
const plate = (w: number, h: number) => {
  const target = new T.RenderTarget(w, h, { depthBuffer: false })
  const map = target.texture
  map.wrapS = T.RepeatWrapping
  map.wrapT = T.MirroredRepeatWrapping
  map.generateMipmaps = true
  map.minFilter = T.LinearMipmapLinearFilter
  return target
}
export function focus() {
  const blank = new T.Texture()
  const reach = [uniform(new T.Vector2()), uniform(new T.Vector2())]
  const passes = [lens(blank, 22, reach[0], 5, 0), lens(blank, 64, reach[1], 16, 1)]
  let plates: T.RenderTarget[] = []
  return {
    /** The painting as a fight sees it, and as a close-up does. */
    shoot(gl: T.WebGPURenderer, painting: T.Texture<HTMLImageElement>) {
      const { width, height } = painting.image
      for (const old of plates) old.dispose()
      plates = [plate(width, height), plate(width >> 1, height >> 1)]
      // In shares of the painting's height, so that discs stay round.
      const near = 2.1 / height,
        far = 8.5 / height
      reach[0].value.set((near * height) / width, near)
      reach[1].value.set((far * height) / width, far)
      const before = gl.getRenderTarget()
      plates.forEach((target, i) => {
        passes[i].map.value = painting
        gl.setRenderTarget(target)
        passes[i].quad.render(gl)
      })
      gl.setRenderTarget(before)
      for (const pass of passes) pass.map.value = blank
      return plates.map((target) => target.texture)
    },
  }
}
