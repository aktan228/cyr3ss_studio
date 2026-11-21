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
  // Settle lateral movement and banking early as the planet fills the view.
  const envelope = smooth(t, 0, 1.5) * (1 - smooth(t, 6.5, 10))
  const rush = smooth(t, 1, 6) * (1 - smooth(t, 7, 10.7))
  position.set((Math.sin(t*1.12)*3.4 + Math.sin(t*2.2)*0.65)*envelope,
    (Math.sin(t*1.47+0.6)*1.7 + Math.sin(t*0.73)*1.1)*envelope, homeDistance + z)
  // Gentle steering keeps the camera settled while nearby objects convey speed.
  rotation.set(Math.sin(t * 0.9) * 0.035 * envelope,
    Math.sin(t * 0.8 + 0.2) * 0.060 * envelope,
    Math.sin(t * 0.8 - 0.65) * 0.028 * envelope, 'YXZ')
  return { rush, fade: smooth(t, 0, 0.7) * (1 - smooth(t, 8.8, 10.8)), arrival: smooth(t, 7.5, 11) }
}
