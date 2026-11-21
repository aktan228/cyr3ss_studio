import * as THREE from 'three'

export const FLIGHT_DURATION = 13.1
export const BACKDROP_REVEAL_START = 10.15
// Time, remaining distance, forward speed. Hermite joins preserve velocity.
const keys = [[0, 360, 12], [1.8, 322, 28], [3.8, 269, 32], [6.0, 169, 39],
  [8.0, 110, 28], [9.5, 72, 28], [10.8, 39, 29], [FLIGHT_DURATION, 0, 0]]
// Each waypoint lies on the near side of its planet, before the new course begins.
// Alongside the distance keys: lateral position, height, desktop yaw, mobile yaw, pitch.
const courses = [
  [0, 0, 0, 0, 0], [0, 0, 0, 0, 0],
  [13, -3, -17, -5, -9], // Mercury
  [-12, 4, 16, 5, 8], // Commerce
  [13, -4, -17, -5, -8], // Ice Planet Blink
  [-12, 5, 22, 9, 12], // Ringed planet
  [0, 0, 0, 0, 0], [0, 0, 0, 0, 0],
]
const smooth = (t, a, b) => THREE.MathUtils.smoothstep(t, a, b)

export function flightPose(time, homeDistance, position, rotation, mobile = false) {
  const t = THREE.MathUtils.clamp(time, 0, FLIGHT_DURATION)
  const i = Math.max(0, keys.findIndex((key, index) => index < keys.length - 1 && t <= keys[index + 1][0]))
  const a = keys[i], b = keys[i + 1], duration = b[0] - a[0]
  const u = (t - a[0]) / duration, u2 = u * u, u3 = u2 * u
  const z = (2*u3-3*u2+1)*a[1] + (u3-2*u2+u)*(-a[2]*duration)
    + (-2*u3+3*u2)*b[1] + (u3-u2)*(-b[2]*duration)
  const [fromX, fromY, fromYaw, fromMobileYaw, fromPitch] = courses[i]
  const [toX, toY, toYaw, toMobileYaw, toPitch] = courses[i + 1]
  const blend = THREE.MathUtils.smootherstep(u, 0, 1)
  const { lerp, degToRad } = THREE.MathUtils
  position.set(lerp(fromX, toX, blend) * (mobile ? 0.48 : 1),
    lerp(fromY, toY, blend) * (mobile ? 0.65 : 1), homeDistance + z)
  rotation.set(degToRad(lerp(fromPitch, toPitch, blend)),
    degToRad(lerp(mobile ? fromMobileYaw : fromYaw, mobile ? toMobileYaw : toYaw, blend)), 0, 'YXZ')
  return {
    rush: smooth(t, 1.2, 6.0) * (1 - smooth(t, 8.2, FLIGHT_DURATION - 0.3)),
    fade: smooth(t, 0, 0.7) * (1 - smooth(t, BACKDROP_REVEAL_START, FLIGHT_DURATION - 0.2)),
    arrival: smooth(t, 9.7, FLIGHT_DURATION),
  }
}
