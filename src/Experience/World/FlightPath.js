import * as THREE from 'three'

export const FLIGHT_DURATION = 14.4
export const FINAL_RUSH_START = 12
export const FINAL_RUSH_PEAK = 12.6
export const BACKDROP_REVEAL_START = 12.9
export const INTRO_PLANET_PLACEMENTS = [
  ['Tatooine', 5, -16, -3, 8, 330, 5.5],
  ['Mercury', 6, 28, 8, -12, 245, 5],
  ['Commerce', 7, -22, -7, 10, 145, 5],
  ['Ice Planet Blink', 8, 24, 8, -8, 90, 4],
]
export const INTRO_BELT_PLACEMENT = [-36, -14, 16, 50]

// Time to turn in, track the planet, then return to the flight heading.
const planetViews = [
  [2.38, 3.18, 3.86, 4.66, INTRO_PLANET_PLACEMENTS[1].slice(2, 6)],
  [5.42, 6.25, 7.04, 7.94, INTRO_PLANET_PLACEMENTS[2].slice(2, 6)],
  [8.00, 8.75, 9.48, 10.30, INTRO_PLANET_PLACEMENTS[3].slice(2, 6)],
  [10.31, 10.94, 11.30, FINAL_RUSH_START, INTRO_BELT_PLACEMENT],
]
// Steady cruise, then a short acceleration and smooth braking into HOME.
const keys = [[0, 360, 25], [FINAL_RUSH_START, 60, 25], [FINAL_RUSH_PEAK, 38, 46], [FLIGHT_DURATION, 0, 0]]
const smooth = (t, a, b) => THREE.MathUtils.smoothstep(t, a, b)

export function flightPose(time, homeDistance, position, rotation, mobile = false) {
  const t = THREE.MathUtils.clamp(time, 0, FLIGHT_DURATION)
  const i = Math.max(0, keys.findIndex((key, index) => index < keys.length - 1 && t <= keys[index + 1][0]))
  const a = keys[i], b = keys[i + 1], duration = b[0] - a[0]
  const u = (t - a[0]) / duration, u2 = u * u, u3 = u2 * u
  const z = (2*u3-3*u2+1)*a[1] + (u3-2*u2+u)*(-a[2]*duration)
    + (-2*u3+3*u2)*b[1] + (u3-u2)*(-b[2]*duration)
  // Settle lateral movement and banking early as the planet fills the view.
  const envelope = smooth(t, 0, 1.5) * (1 - smooth(t, 9.5, FINAL_RUSH_START))
  const rush = smooth(t, FINAL_RUSH_START, FINAL_RUSH_PEAK) * (1 - smooth(t, FINAL_RUSH_PEAK, 13.7))
  position.set((Math.sin(t*1.12)*3.4 + Math.sin(t*2.2)*0.65)*envelope,
    (Math.sin(t*1.47+0.6)*1.7 + Math.sin(t*0.73)*1.1)*envelope, homeDistance + z)
  // Gentle steering keeps the camera settled while nearby objects convey speed.
  rotation.set(Math.sin(t * 0.9) * 0.035 * envelope,
    Math.sin(t * 0.8 + 0.2) * 0.060 * envelope,
    Math.sin(t * 0.8 - 0.65) * 0.028 * envelope, 'YXZ')
  const view = planetViews.find(([start, , , end]) => t > start && t < end)
  if (view) {
    const [start, trackStart, trackEnd, end, [desktopX, mobileX, y, z]] = view
    const dx = (mobile ? mobileX : desktopX) - position.x
    const dy = y - position.y
    const depth = position.z - z
    const yaw = -Math.atan2(dx, depth)
    const pitch = Math.atan2(dy, Math.hypot(dx, depth))
    const blend = THREE.MathUtils.smootherstep(t, start, trackStart)
      * (1 - THREE.MathUtils.smootherstep(t, trackEnd, end))
    rotation.y += 0.68 * Math.tanh((yaw - rotation.y) / 0.68) * blend
    rotation.x += 0.40 * Math.tanh((pitch - rotation.x) / 0.40) * blend
  }
  return {
    rush,
    fade: smooth(t, 0, 0.7) * (1 - smooth(t, BACKDROP_REVEAL_START, FLIGHT_DURATION - 0.2)),
    arrival: smooth(t, FINAL_RUSH_PEAK, FLIGHT_DURATION),
  }
}
