import * as THREE from 'three'
import { Config } from './Config.js'
import { PATH_STOPS } from './JourneyPath.js'

// Travel time, rather than progress units: short corridor legs deserve as
// much screen time as the departure. Small wheel deltas still respond at once.
const PACING_STOPS = [0, 0.5, 0.7, 0.8, 0.896, 0.98, 1]
const TIMES = [0, 3.4, 6.9, 10.4, 11.84, 13.10, 13.4]
const { clamp, mapLinear, smoothstep, smootherstep } = THREE.MathUtils

function remap(value, from, to) {
  let i = 0
  while (i < from.length - 2 && value > from[i + 1]) i++
  return mapLinear(value, from[i], from[i + 1], to[i], to[i + 1])
}

export function advanceJourney(progress, target, dt, reduced = false, motion, times = TIMES, speedScale = 1) {
  if (reduced || progress === target) {
    if (motion) motion.velocity = 0
    return target
  }
  if (dt <= 0) return progress
  let current = remap(progress, PACING_STOPS, times)
  const destination = remap(target, PACING_STOPS, times)
  const boost = clamp(speedScale - 1, 0, 2.25)
  const cruise = 1.32 + .54 * boost
  let velocity = motion?.velocity ?? 0
  const count = Math.ceil(dt * 144)
  const h = dt / count
  for (let i = 0; i < count; i++) {
    const remaining = destination - current
    // The two ninety-degree movements at the end need more screen time than
    // the translational legs. Ease into a soft cap before the first tilt.
    const tilt = smoothstep(current, times[3] - .55, times[3] + .34)
    const limit = motion ? cruise - .12 * boost * tilt : cruise
    const speed = clamp(remaining * (motion ? 5.8 + .6 * boost : 10), -limit, limit)
    const reversing = speed * velocity < 0
    const braking = smoothstep(Math.abs(velocity), Math.abs(speed), Math.abs(speed) + .7)
    const closePass = smoothstep(current, times[2] - .45, times[2] + .45) * (1 - tilt)
    const response = 8.7 + 1.25 * closePass + .7 * tilt
    const rate = reversing ? 16 + 7 * smoothstep(Math.abs(velocity), 0, 2)
      : response + 2.6 * braking + 5 * (1 - smoothstep(Math.abs(remaining), 0, .55))
    const decay = Math.exp(-rate * h)
    // Integral of exponential damping, including the fraction of a frame
    // spent braking in the old direction. Retargeting never zeros velocity.
    if (!motion) velocity = speed
    const step = speed * h + (velocity - speed) * (1 - decay) / rate
    velocity = speed + (velocity - speed) * decay
    if (remaining * (remaining - step) <= 0 || (Math.abs(remaining) < .0006 && step * remaining >= 0)) {
      if (motion) motion.velocity = 0
      return target
    }
    current = clamp(current + step, 0, times[6])
  }
  if (motion) motion.velocity = velocity
  return remap(current, times, PACING_STOPS)
}

export default class JourneyFlight {
  constructor() {
    this.velocity = 0
    this.lensLoad = 0
    this.rotation = new THREE.Euler(0, 0, 0, 'YXZ')
    this.turn = new THREE.Quaternion()
    this.right = new THREE.Vector3()
    this.up = new THREE.Vector3()
  }

  updateLens(dt, settled) {
    const force = THREE.MathUtils.smoothstep(Math.abs(this.velocity), 1.4, 2.45)
    this.lensLoad = settled ? 0 : THREE.MathUtils.damp(this.lensLoad, force,
      force > this.lensLoad ? 6 : 4, dt)
  }

  apply(route, progress, camera, reduced = false, rejoining = false) {
    let index = 0
    while (index < PATH_STOPS.length - 2 && progress > PATH_STOPS[index + 1]) index++
    const raw = THREE.MathUtils.clamp((progress - PATH_STOPS[index]) / (PATH_STOPS[index + 1] - PATH_STOPS[index]), 0, 1)
    // Leave HOME still while the shell separates. Keep SOCIALS arrival calm and level.
    const u = raw
    const arcStrength = index === 4 ? 0 : (index >= 1 && index <= 3 ? 0.15 : 1)
    const envelope = reduced || rejoining || index === 0 || u === 0 || u === 1 ? 0 : Math.sin(Math.PI * u) ** 2 * arcStrength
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
    // Settle the lens before the overhead dive. Orbit re-entry can suppress
    // the camera offsets independently, keeping the lens continuous.
    const end = index === 4 ? .896 : PATH_STOPS[index + 1]
    let fov = Config.camera.fov
    if (!reduced && index > 0 && progress > PATH_STOPS[index] && progress < end) {
      const phase = (progress - PATH_STOPS[index]) / (end - PATH_STOPS[index])
      const weight = Math.sin(Math.PI * phase) ** 2
      const travel = index === 3 ? 1.85 : index === 2 ? 1.15 : .85
      fov += (travel + .42 * this.lensLoad) * weight * (1 - .42 * route.portrait)
    }
    if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix() }
    camera.updateMatrixWorld()
  }
}
