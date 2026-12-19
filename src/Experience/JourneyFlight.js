import * as THREE from 'three'
import { Config } from './Config.js'
import { PATH_STOPS } from './JourneyPath.js'

// Independent of frame rate and of the uneven progress intervals used by
// the fracture and particle shaders. Velocity is in route seconds / second.
const PACING_STOPS = [0, .5, .7, .8, .896, .98, 1]
const TIMES = [0, 3.46, 6.68, 9.82, 11.60, 12.37, 13.78]
const { clamp, mapLinear, smoothstep, smootherstep } = THREE.MathUtils

function remap(value, from, to) {
  let i = 0
  while (i < from.length - 2 && value > from[i + 1]) i++
  return mapLinear(value, from[i], from[i + 1], to[i], to[i + 1])
}

export function advanceJourney(progress, target, dt, reduced = false, motion, times = TIMES, speedScale = 1, drive = 1) {
  if (reduced || progress === target) {
    if (motion) motion.velocity = 0
    return target
  }
  if (dt <= 0) return progress
  let current = remap(progress, PACING_STOPS, times)
  const destination = remap(target, PACING_STOPS, times)
  const boost = clamp(speedScale - 1, 0, 2.25)
  const cruise = 1.4 + .49 * boost
  let velocity = motion?.velocity ?? 0
  const count = Math.ceil(dt * 144)
  const h = dt / count
  for (let i = 0; i < count; i++) {
    const remaining = destination - current
    // The two ninety-degree movements at the end need more screen time than
    // the translational legs. Ease into a soft cap before the first tilt.
    const tilt = smoothstep(current, times[3] - .55, times[3] + .34)
    const limit = drive * (motion ? cruise + (1.25 + .16 * boost - cruise) * tilt : cruise)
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
  }

  // Once per rendered frame. Reference samples for orbit re-entry must
  // never integrate a second time. Freeze the follower on Escape.
  updateLens(dt, settled) {
    const force = smoothstep(Math.abs(this.velocity), 1.4, 2.45)
    this.lensLoad = settled ? 0 : THREE.MathUtils.damp(this.lensLoad, force,
      force > this.lensLoad ? 6 : 4, dt)
  }

  apply(route, progress, camera, reduced = false) {
    let index = 0
    while (index < PATH_STOPS.length - 2 && progress > PATH_STOPS[index + 1]) index++
    const end = index === 4 ? .896 : PATH_STOPS[index + 1]
    const u = clamp((progress - PATH_STOPS[index]) / (end - PATH_STOPS[index]), 0, 1)
    let lens = Config.camera.fov
    if (!reduced && u > 0 && u < 1) {
      const weight = Math.sin(Math.PI * u) ** 2
      if (index === 0) {
        // A slow push into the engraving gives way to recoil as the faults
        // open. All of it is a function of progress, including on rewind.
        const load = smootherstep(u, 0, .57) * (1 - smootherstep(u, .58, .85))
        const release = smootherstep(u, .67, .84) * (1 - smootherstep(u, .84, 1))
        camera.translateZ(route.homeDistance * (.052 * release - .056 * load))
        const brace = smootherstep(u, .26, .67) * (1 - smootherstep(u, .67, .96))
        camera.translateY(route.homeDistance * .013 * brace)
        camera.translateX(-.13 * weight)
        this.rotation.set(.002 * weight - .009 * brace, -.012 * weight, .012 * (load - release))
      } else {
        // Follow the speed profile of the shot, independent of wheel bursts.
        // Zero slope at both ends keeps pauses and reverse travel continuous.
        const travel = index === 3 ? 1.85 : index === 2 ? 1.15 : .85
        lens += (travel + .42 * this.lensLoad) * weight * (1 - .42 * route.portrait)
        const sign = index === 2 || index === 4 ? -1 : 1
        const counter = index === 2 || index === 3 ? .34 * Math.sin(Math.PI * 2 * u) : 0
        const bank = sign * weight * (.6 + .9 * Math.cos(Math.PI * u) + counter) * (1 - .27 * route.portrait)
        this.rotation.set(0, 0, (index === 1 ? .018 : .052) * bank)
      }
      this.turn.setFromEuler(this.rotation)
      camera.quaternion.multiply(this.turn)
      camera.up.set(0, 1, 0).applyQuaternion(camera.quaternion)
    }
    if (camera.fov !== lens) {
      camera.fov = lens
      camera.updateProjectionMatrix()
    }
    camera.updateMatrixWorld()
  }
}
