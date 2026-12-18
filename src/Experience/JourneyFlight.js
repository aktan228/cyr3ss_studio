import * as THREE from 'three'
import { Config } from './Config.js'
import { PATH_STOPS } from './JourneyPath.js'

// Travel time, rather than progress units: short corridor legs deserve as
// much screen time as the departure. Small wheel deltas still respond at once.
const PACING_STOPS = [0, 0.5, 0.7, 0.8, 0.896, 0.98, 1]
const TIMES = [0, 3.4, 6.9, 10.4, 11.45, 12.35, 13.4]
function remap(value, from, to) {
  let i = 0
  while (i < from.length - 2 && value > from[i + 1]) i++
  return THREE.MathUtils.mapLinear(value, from[i], from[i + 1], to[i], to[i + 1])
}

export function advanceJourney(progress, target, dt, reduced = false, motion, times = TIMES, speedScale = 1) {
  if (reduced || progress === target) {
    if (motion) motion.velocity = 0
    return target
  }
  const current = remap(progress, PACING_STOPS, times)
  const destination = remap(target, PACING_STOPS, times)
  const delta = destination - current
  const maxCruise = 1.22 * speedScale
  const gain = speedScale > 1 ? 4.2 * (1 + (speedScale - 1) * 0.35) : 5
  const accel = speedScale > 1 ? 7.5 * (1 + (speedScale - 1) * 0.35) : 8
  const settleEps = speedScale > 1 ? 0.0018 : 0.0007
  const cruise = THREE.MathUtils.clamp(delta * gain, -maxCruise, maxCruise)
  const initial = motion ? motion.velocity : cruise
  const decay = Math.exp(-accel * dt)
  const step = cruise * dt + (initial - cruise) * (1 - decay) / accel
  if (motion) motion.velocity = cruise + (initial - cruise) * decay
  if ((delta - step) * delta <= 0 || (Math.abs(delta) < settleEps && step * delta >= 0 && dt > 0)) {
    if (motion) motion.velocity = 0
    return target
  }
  return remap(THREE.MathUtils.clamp(current + step, 0, times.at(-1)), times, PACING_STOPS)
}

export default class JourneyFlight {
  constructor() {
    this.velocity = 0
    this.rotation = new THREE.Euler(0, 0, 0, 'YXZ')
    this.turn = new THREE.Quaternion()
    this.right = new THREE.Vector3()
    this.up = new THREE.Vector3()
  }

  apply(route, progress, camera, reduced = false) {
    let index = 0
    while (index < PATH_STOPS.length - 2 && progress > PATH_STOPS[index + 1]) index++
    const raw = THREE.MathUtils.clamp((progress - PATH_STOPS[index]) / (PATH_STOPS[index + 1] - PATH_STOPS[index]), 0, 1)
    // Leave HOME still while the shell separates. At SOCIALS finish the
    // banking before alignment, preserving the perpendicular crown descent.
    const end = index === 4 ? 0.48 : 1
    const u = THREE.MathUtils.clamp(raw / end, 0, 1)
    const arcStrength = index >= 1 && index <= 3 ? 0.15 : 1
    const envelope = reduced || index === 0 || u === 0 || u === 1 ? 0 : Math.sin(Math.PI * u) ** 2 * arcStrength
    const wave = Math.sin(Math.PI * 2 * u)
    const sign = index % 2 ? 1 : -1
    this.right.set(1, 0, 0).applyQuaternion(camera.quaternion)
    this.up.set(0, 1, 0).applyQuaternion(camera.quaternion)
    camera.position.addScaledVector(this.right, sign * wave * envelope * 0.55)
    camera.position.addScaledVector(this.up, Math.sin(Math.PI * u) * envelope * 0.24)
    this.rotation.set(0.075 * envelope * wave, sign * 0.16 * envelope * wave,
      sign * 0.23 * envelope * wave, 'YXZ')
    this.turn.setFromEuler(this.rotation)
    camera.quaternion.multiply(this.turn)
    camera.up.set(0, 1, 0).applyQuaternion(camera.quaternion)
    // Keep object scale stable: changing the lens reads as pulling away.
    const fov = Config.camera.fov
    if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix() }
    camera.updateMatrixWorld()
  }
}
