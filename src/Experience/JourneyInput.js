import * as THREE from 'three'
import { VISIT_STOPS } from './JourneyPath.js'

// Wait through diagonal jitter, then prefer travel on an exact diagonal.
export function touchAxis(dx, dy) {
  const x = Math.abs(dx), y = Math.abs(dy)
  const distance = Math.max(x, y)
  if (distance < 8 || (distance < 19 && Math.abs(x - y) < .22 * distance)) return null
  return x > y ? 'horizontal' : 'vertical'
}

export const ASTEROID_CLEARANCE_MIN = 2.55
export const ASTEROID_CLEARANCE_MARGIN = 0.50
const clearanceOffset = new THREE.Vector3()

export function enforceAsteroidClearance(camera, targets, fallbackUp) {
  if (!targets?.length) return
  const soft = ASTEROID_CLEARANCE_MIN + ASTEROID_CLEARANCE_MARGIN
  const hardEdge = ASTEROID_CLEARANCE_MIN - ASTEROID_CLEARANCE_MARGIN
  const count = Math.min(3, targets.length)
  let adjusted = false
  for (let i = 0; i < count; i++) {
    clearanceOffset.subVectors(camera.position, targets[i])
    const dist = clearanceOffset.length()
    if (dist >= soft) continue
    let targetDist
    if (dist <= hardEdge) {
      targetDist = ASTEROID_CLEARANCE_MIN
    } else {
      const t = (soft - dist) / (2 * ASTEROID_CLEARANCE_MARGIN)
      targetDist = dist + ASTEROID_CLEARANCE_MARGIN * t * t
    }
    if (dist < 1e-4) {
      clearanceOffset.copy(fallbackUp ?? camera.up)
      if (clearanceOffset.lengthSq() < 1e-6) clearanceOffset.set(0, 1, 0)
      clearanceOffset.normalize()
    } else {
      clearanceOffset.divideScalar(dist)
    }
    camera.position.copy(targets[i]).addScaledVector(clearanceOffset, targetDist)
    adjusted = true
  }
  if (adjusted) camera.updateMatrixWorld()
}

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
    this.startQuat = new THREE.Quaternion()
    this.targetQuat = new THREE.Quaternion()
    this.orbitOffset = new THREE.Quaternion()
    this.quatOffset = new THREE.Quaternion()
    this.identity = new THREE.Quaternion()
    this.tmpQuat = new THREE.Quaternion()
    this.tmpDir = new THREE.Vector3()
    this.startDir = new THREE.Vector3()
    this.refDir = new THREE.Vector3()
    this.p0 = new THREE.Vector3()
    this.p1 = new THREE.Vector3()
    this.p2 = new THREE.Vector3()
    this.pivot = new THREE.Vector3()
    this.startDist = 0
    this.blendMode = false
    this.active = false
  }
  captureBlend(progress, target, actual, reference, orbitFocus, endProgress) {
    this.direction = Math.sign(target - progress)
    this.start = progress
    this.span = Math.max(.0001, Math.abs(endProgress - progress))
    this.pivot.copy(orbitFocus)
    this.startDir.subVectors(actual.position, this.pivot)
    this.startDist = Math.max(0.001, this.startDir.length())
    this.startDir.divideScalar(this.startDist)
    this.refDir.subVectors(reference.position, this.pivot).normalize()
    this.orbitOffset.setFromUnitVectors(this.refDir, this.startDir)
    this.quatOffset.copy(reference.quaternion).invert().premultiply(actual.quaternion)
    if (this.quatOffset.w < 0) {
      this.quatOffset.set(-this.quatOffset.x, -this.quatOffset.y, -this.quatOffset.z, -this.quatOffset.w)
    }
    this.blendMode = true
    this.active = true
  }
  capture(progress, target, actual, reference, focus, orbitFocus, targetPosition, targetQuaternion, midPosition, obstacles) {
    this.blendMode = false
    const direction = Math.sign(target - progress)
    this.direction = direction
    this.start = progress
    this.span = Math.max(.0001, Math.abs(target - progress))
    this.pivot.copy(orbitFocus)
    this.p0.copy(actual.position)
    this.p2.copy(targetPosition ?? reference.position)
    if (midPosition) this.p1.copy(midPosition)
    else this.p1.copy(this.p0).lerp(this.p2, 0.5)

    // Pre-clear the quadratic Bézier control point P1 against all 3 asteroids
    // before flight starts so the curve glides smoothly outside 3.55 without
    // ever touching the 2.55 hard shield or hitting an abrupt u=0.88 corner.
    if (obstacles?.length) {
      const safeRadius = 3.55
      const count = Math.min(3, obstacles.length)
      const pt = new THREE.Vector3(), diff = new THREE.Vector3(), chord = new THREE.Vector3().subVectors(this.p2, this.p0)
      const chordLenSq = Math.max(1e-6, chord.lengthSq())
      const perp = new THREE.Vector3()
      for (let iter = 0; iter < 6; iter++) {
        let worstPen = 0, worstS = 0.5
        const pushDir = new THREE.Vector3()
        for (let i = 0; i < count; i++) {
          const center = obstacles[i]
          for (let k = 1; k <= 19; k++) {
            const s = k / 20
            const inv = 1 - s
            pt.set(
              inv * inv * this.p0.x + 2 * inv * s * this.p1.x + s * s * this.p2.x,
              inv * inv * this.p0.y + 2 * inv * s * this.p1.y + s * s * this.p2.y,
              inv * inv * this.p0.z + 2 * inv * s * this.p1.z + s * s * this.p2.z,
            )
            diff.subVectors(pt, center)
            const dist = diff.length()
            const pen = safeRadius - dist
            if (pen > worstPen) {
              worstPen = pen
              worstS = s
              // Push perpendicular to the chord so points collinear with an
              // obstacle center sidestep cleanly instead of sliding along it.
              perp.copy(diff).addScaledVector(chord, -diff.dot(chord) / chordLenSq)
              if (perp.lengthSq() > 1e-4) {
                pushDir.copy(perp).normalize()
              } else {
                pushDir.crossVectors(chord, actual.up)
                if (pushDir.lengthSq() < 1e-4) pushDir.set(0, 1, 0)
                pushDir.normalize()
              }
            }
          }
        }
        if (worstPen <= 0.01) break
        const weight = Math.max(0.25, 2 * worstS * (1 - worstS))
        this.p1.addScaledVector(pushDir, (worstPen + 0.12) / weight)
      }
    }

    this.startQuat.copy(actual.quaternion)
    this.targetQuat.copy(targetQuaternion ?? reference.quaternion)
    if (this.startQuat.dot(this.targetQuat) < 0) {
      this.targetQuat.set(-this.targetQuat.x, -this.targetQuat.y, -this.targetQuat.z, -this.targetQuat.w)
    }
    this.active = true
  }
  apply(progress, camera, focus) {
    if (!this.active) return
    const u = THREE.MathUtils.clamp(Math.abs(progress - this.start) / this.span, 0, 1)
    if (this.blendMode) {
      // C2 spherical blend around the pivot straight onto the live canonical curve:
      // zero position gap, zero velocity kink, zero corner at merge, and never
      // cuts inside the asteroid even after a 180° orbit.
      const w = 1 - THREE.MathUtils.smootherstep(u, 0, 1)
      this.tmpDir.subVectors(camera.position, this.pivot)
      const refDist = Math.max(0.001, this.tmpDir.length())
      this.tmpDir.divideScalar(refDist)
      this.tmpQuat.copy(this.identity).slerp(this.orbitOffset, w)
      this.tmpDir.applyQuaternion(this.tmpQuat)
      const dist = THREE.MathUtils.lerp(refDist, this.startDist, w)
      camera.position.copy(this.pivot).addScaledVector(this.tmpDir, dist)
      this.tmpQuat.copy(this.identity).slerp(this.quatOffset, w)
      camera.quaternion.premultiply(this.tmpQuat)
      camera.up.set(0, 1, 0).applyQuaternion(camera.quaternion)
      camera.updateMatrixWorld()
      if (u >= 1) this.active = false
      return
    }
    const s = THREE.MathUtils.smootherstep(u, 0, 1)
    const inv = 1 - s
    camera.position.set(
      inv * inv * this.p0.x + 2 * inv * s * this.p1.x + s * s * this.p2.x,
      inv * inv * this.p0.y + 2 * inv * s * this.p1.y + s * s * this.p2.y,
      inv * inv * this.p0.z + 2 * inv * s * this.p1.z + s * s * this.p2.z,
    )
    camera.quaternion.copy(this.startQuat).slerp(this.targetQuat, s)
    camera.up.set(0, 1, 0).applyQuaternion(camera.quaternion)
    camera.updateMatrixWorld()
    if (u >= 1) this.active = false
  }
}
