import * as THREE from 'three'
import { applyRockSurface } from './RockSurface.js'
import { fracturePhases, SHARD_OPEN_DISTANCE } from './FractureMotion.js'

export default class CrumblingChips {
  constructor(cutGeometry) {
    this.count = 24
    this.material = new THREE.MeshStandardMaterial({ color: 0xaaa69f, roughness: 0.96, metalness: 0.05 })
    applyRockSurface(this.material)
    this.mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), this.material, this.count)
    this.mesh.name = 'Temporary_Edge_Chips'
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    this.mesh.frustumCulled = false
    this.mesh.visible = false
    const position = cutGeometry.getAttribute('position')
    const centers = cutGeometry.getAttribute('fractureCenter')
    const params = cutGeometry.getAttribute('fractureParams')
    const candidates = [[], [], []]
    const point = new THREE.Vector3()
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i)
      if (point.length() > 0.61) candidates[Math.round(params.getZ(i))].push({
        origin: point.clone(), center: new THREE.Vector3().fromBufferAttribute(centers, i), pieceDelay: params.getY(i),
      })
    }
    this.chips = []
    for (let label = 0; label < 3; label++) {
      const points = candidates[label]
      if (!points.length) throw new Error('Each asteroid needs edge chip anchors')
      for (let i = 0; i < 8; i++) {
        const sample = points[Math.floor((i + 0.37) / 8 * points.length)]
        this.chips.push({ ...sample, label, delay: i / 8 * 0.44, size: 0.045 + (i * 0.618 % 1) * 0.07,
          outward: sample.origin.clone().sub(sample.center).normalize(), phase: i * 2.399 + label })
      }
    }
    this.dummy = new THREE.Object3D()
    this.rotation = new THREE.Quaternion()
    this.targetRotation = new THREE.Quaternion()
    this.normal = new THREE.Vector3()
    this.center = new THREE.Vector3()
    this.offset = new THREE.Vector3()
  }

  setProgress(opening, erosion, targets, flightAxis, burstTargets = targets) {
    const phases = fracturePhases(opening)
    this.mesh.visible = erosion > 0 && erosion < 1
    if (!this.mesh.visible) return
    this.chips.forEach((chip, index) => {
      const pieceOpening = phases.turn
      const t = THREE.MathUtils.clamp((erosion - chip.delay) / (1 - chip.delay), 0, 1)
      const size = THREE.MathUtils.smoothstep(t, 0, 0.08) * (1 - THREE.MathUtils.smoothstep(t, 0.90, 1)) * chip.size
      this.normal.copy(chip.center).normalize()
      this.targetRotation.setFromUnitVectors(this.normal, flightAxis)
      this.rotation.identity().slerp(this.targetRotation, pieceOpening)
      this.center.copy(chip.center).multiplyScalar(1 + (SHARD_OPEN_DISTANCE - 1) * phases.separation).lerp(burstTargets[chip.label], phases.burst).lerp(targets[chip.label], phases.arrangement)
      this.offset.copy(chip.origin).sub(chip.center).addScaledVector(chip.outward, t * t * 14).applyQuaternion(this.rotation)
      this.dummy.position.copy(this.center).add(this.offset)
      this.dummy.rotation.set(chip.phase + t * 12.2, t * 9.1, chip.phase * 0.7)
      this.dummy.scale.set(size * 1.3, size * 0.8, size)
      this.dummy.updateMatrix()
      this.mesh.setMatrixAt(index, this.dummy.matrix)
    })
    this.mesh.instanceMatrix.needsUpdate = true
  }
}
