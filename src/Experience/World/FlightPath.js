import * as THREE from 'three'

export const FLIGHT_DURATION = 11
export const BACKDROP_REVEAL_START = 8
export const INTRO_PLANET_PLACEMENTS = [
  ['Tatooine', 5, -16, -3, 8, 330, 5.5],
  ['Mercury', 6, 28, 8, -12, 245, 5],
  ['Commerce', 7, -22, -7, 10, 145, 5],
  ['Ice Planet Blink', 8, 24, 8, -8, 90, 4],
]
export const INTRO_BELT_PLACEMENT = [-36, -14, 16, 50]

// Ease into each glance and back to the flight heading before passing the planet.
const planetGlances = [
  [2.65, 3.50, 4.25, INTRO_PLANET_PLACEMENTS[1].slice(2, 6)],
  [4.30, 5.08, 5.73, INTRO_PLANET_PLACEMENTS[2].slice(2, 6)],
  [5.76, 6.14, 6.59, INTRO_PLANET_PLACEMENTS[3].slice(2, 6)],
  [6.62, 7.12, 7.54, INTRO_BELT_PLACEMENT],
]
// Time, remaining distance, forward speed. Hermite joins preserve velocity.
const keys = [[0, 360, 4], [2, 338, 22], [4.5, 235, 60], [7, 66, 48], [9, 14, 10], [11, 0, 0]]
const smooth = (t, a, b) => THREE.MathUtils.smoothstep(t, a, b)

export function flightPose(time, homeDistance, position, rotation, mobile = false) {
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
  const glance = planetGlances.find(([start, , end]) => t > start && t < end)
  if (glance) {
    const [start, peak, end, [desktopX, mobileX, y, z]] = glance
    const dx = (mobile ? mobileX : desktopX) - position.x
    const dy = y - position.y
    const depth = position.z - z
    const yaw = -Math.atan2(dx, depth)
    const pitch = Math.atan2(dy, Math.hypot(dx, depth))
    const blend = THREE.MathUtils.smootherstep(t, start, peak)
      * (1 - THREE.MathUtils.smootherstep(t, peak, end))
    // Smooth limits keep close planets from pulling the camera off its route.
    rotation.y += 0.115 * Math.tanh((yaw - rotation.y) / 0.115) * blend
    rotation.x += 0.058 * Math.tanh((pitch - rotation.x) / 0.058) * blend
  }
  return { rush, fade: smooth(t, 0, 0.7) * (1 - smooth(t, 8.8, 10.8)), arrival: smooth(t, 7.5, 11) }
}
