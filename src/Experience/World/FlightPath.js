import * as THREE from 'three'

export const FLIGHT_DURATION = 11
export const BACKDROP_REVEAL_START = 8
// Time, remaining distance, forward speed. Hermite joins preserve velocity.
const keys = [[0, 360, 4], [2, 338, 22], [4.5, 235, 60], [7, 66, 48], [9, 14, 10], [11, 0, 0]]
const smooth = (t, a, b) => THREE.MathUtils.smoothstep(t, a, b)

export function flightPose(time, homeDistance, position, rotation) {
  const t = THREE.MathUtils.clamp(time, 0, FLIGHT_DURATION)
  const i = Math.max(0, keys.findIndex((key, index) => index < keys.length - 1 && t <= keys[index + 1][0]))
  const a = keys[i], b = keys[i + 1], duration = b[0] - a[0]
  const u = (t - a[0]) / duration, u2 = u * u, u3 = u2 * u
  const z = (2*u3-3*u2+1)*a[1] + (u3-2*u2+u)*(-a[2]*duration)
    + (-2*u3+3*u2)*b[1] + (u3-u2)*(-b[2]*duration)
  // Ease into the first bend and straighten out before the C3 approach.
  const ease = THREE.MathUtils.smootherstep
  const envelope = ease(t, 0, 1.5) * (1 - ease(t, 6.9, 9.8))
  const rush = smooth(t, 1, 6) * (1 - smooth(t, 7, 10.7))
  const phase = t * 1.38
  const bend = Math.sin(phase) * envelope
  position.set(10 * bend, 0.8 * Math.sin(phase * 0.5) * envelope, homeDistance + z)
  // A small turn and bank follow the bend without shaking the view.
  rotation.set(0, -0.075 * Math.cos(phase) * envelope, -0.028 * bend, 'YXZ')
  return { rush, fade: smooth(t, 0, 0.7) * (1 - smooth(t, 8.8, 10.8)), arrival: smooth(t, 7.5, 11) }
}
