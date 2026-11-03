import * as THREE from 'three'
import { VISIT_STOPS } from './JourneyPath.js'

// Reduce input gain over the last quarter of an approach. The nonzero floor
// keeps stops reachable; integration prevents large wheel deltas skipping it.
export function approachProgress(progress, amount) {
  if (!amount) return progress
  const direction = Math.sign(amount)
  const next = direction > 0 ? VISIT_STOPS.find(p => p > progress)
    : [...VISIT_STOPS].reverse().find(p => p < progress)
  if (next === undefined) return progress
  const index = VISIT_STOPS.indexOf(next)
  const length = direction > 0 ? next - VISIT_STOPS[index - 1] : VISIT_STOPS[index + 1] - next
  let remaining = Math.abs(amount), p = progress
  while (remaining > 1e-10) {
    const step = Math.min(remaining, .002)
    const proximity = Math.abs(next - p) / (length * .25)
    const gain = .3 + .7 * THREE.MathUtils.smoothstep(proximity, 0, 1)
    const moved = p + direction * step * gain
    if (direction * (moved - next) >= 0) return next
    p = moved; remaining -= step
  }
  return THREE.MathUtils.clamp(p, 0, 1)
}

export class InspectionRejoin {
  constructor() {
    this.rotation = new THREE.Quaternion()
    this.blend = new THREE.Quaternion()
    this.pivotOffset = new THREE.Vector3()
    this.pivot = new THREE.Vector3()
    this.active = false
  }
  capture(progress, target, actual, reference, focus, orbitFocus) {
    const direction = Math.sign(target - progress)
    this.direction = direction
    const stop = direction > 0 ? VISIT_STOPS.find(p => p > progress)
      : [...VISIT_STOPS].reverse().find(p => p < progress)
    this.start = progress
    this.span = Math.max(.0001, Math.abs((stop ?? target) - progress))
    this.rotation.copy(reference.quaternion).invert().premultiply(actual.quaternion)
    this.pivotOffset.copy(orbitFocus).sub(focus)
    this.active = true
  }
  apply(progress, camera, focus) {
    if (!this.active) return
    const weight = 1 - THREE.MathUtils.smootherstep(Math.abs(progress - this.start), 0, this.span)
    this.blend.identity().slerp(this.rotation, weight)
    this.pivot.copy(focus).addScaledVector(this.pivotOffset, weight)
    // Rejoin on an orbital arc, rather than a straight chord through the rock.
    camera.position.sub(this.pivot).applyQuaternion(this.blend).add(this.pivot)
    camera.quaternion.premultiply(this.blend)
    camera.up.set(0, 1, 0).applyQuaternion(camera.quaternion)
    camera.updateMatrixWorld()
    if (weight === 0) this.active = false
  }
}
