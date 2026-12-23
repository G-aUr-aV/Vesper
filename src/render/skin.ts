import * as T from 'three/webgpu'
import { attribute, positionGeometry, positionLocal, uniformArray, vec4, If, Fn } from 'three/tsl'

// This fixed rig fits into a 2.1 KiB block on both graphics backends.
// Fold the bind transforms into each joint once per draw. Keep the
// artwork, all four weights and the existing skinned mesh for animation.
export function skin(body: T.SkinnedMesh, material: T.MeshBasicNodeMaterial) {
  const { bones, boneInverses } = body.skeleton
  const matrices = bones.map(() => new T.Matrix4())
  const palette = uniformArray(matrices, 'mat4' as const)
  body.onBeforeRender = () => {
    for (let i = 0; i < bones.length; i++) {
      matrices[i]
        .multiplyMatrices(body.bindMatrixInverse, bones[i].matrixWorld)
        .multiply(boneInverses[i])
        .multiply(body.bindMatrix)
    }
  }
  // Each mesh has its own uniform block. The GPU pipeline still shares
  // the same shader code, but a mirror cannot reuse the first pose.
  material.customProgramCacheKey = () => 'VesperSkin:' + body.uuid
  const project = Fn(() => {
    const joints = attribute('skinIndex', 'uvec4')
    const weights = attribute('skinWeight', 'vec4')
    const p = vec4(positionGeometry, 1)
    const point = palette.element(joints.x).mul(p).mul(weights.x).toVar()
    If(weights.y.greaterThan(0), () => {
      point.addAssign(palette.element(joints.y).mul(p).mul(weights.y))
    })
    If(weights.z.add(weights.w).greaterThan(0), () => {
      point.addAssign(palette.element(joints.z).mul(p).mul(weights.z))
      point.addAssign(palette.element(joints.w).mul(p).mul(weights.w))
    })
    return point.xyz
  })
  material.setupPosition = () => {
    positionLocal.assign(project())
    return positionLocal
  }
  return palette
}
