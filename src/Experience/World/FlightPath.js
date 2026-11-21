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
  // Broad head turns, bank through the turn, then small acceleration vibration.
  const shake = rush * 0.007 * (1 - smooth(t, 5.5, 8))
  rotation.set((Math.sin(t*1.47)*0.095 + Math.sin(t*0.72)*0.055)*envelope + Math.sin(t*23)*shake,
    (Math.sin(t*1.12+0.2)*0.19 + Math.sin(t*2.2)*0.025)*envelope + Math.sin(t*19)*shake,
    (Math.sin(t*1.12-0.65)*0.23 + Math.sin(t*2.05)*0.045)*envelope + Math.sin(t*17)*shake*0.5, 'YXZ')
  return { rush, fade: smooth(t, 0, 0.7) * (1 - smooth(t, 8.8, 10.8)), arrival: smooth(t, 7.5, 11) }
}
