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

// Broad lateral arcs carry the camera toward the viewing side of each planet.
const route = [
  [0, 0, 0], [1.5, 0, 0], [3.60, 11, -2], [6.65, -10, 2],
  [9.10, 11, -2], [11.08, -9, 3], [12.85, 0, 0], [FLIGHT_DURATION, 0, 0],
]
// Time, desktop yaw, mobile yaw, pitch in degrees. Hold the framing across each pass.
const views = [
  [0, 0, 0, 0], [1.68, 0, 0, 0],
  [3.22, -17, -5, -11], [3.86, -17, -5, -11], // Mercury
  [6.25, 12, 3, 8], [6.88, 12, 3, 8], // Commerce
  [8.77, -14, -4, -8], [9.30, -14, -4, -8], // Blink
  [10.99, 18, 7, 13], [11.20, 18, 7, 13], // Belt planet
  [12.78, 0, 0, 0], [FLIGHT_DURATION, 0, 0, 0],
]
// Steady cruise, then a short acceleration and smooth braking into HOME.
const keys = [[0, 360, 25], [FINAL_RUSH_START, 60, 25], [FINAL_RUSH_PEAK, 38, 46], [FLIGHT_DURATION, 0, 0]]
const smooth = (t, a, b) => THREE.MathUtils.smoothstep(t, a, b)
const segmentIndex = (track, t) => track.findIndex(([end], index) => index > 0 && t <= end) - 1

export function flightPose(time, homeDistance, position, rotation, mobile = false) {
  const t = THREE.MathUtils.clamp(time, 0, FLIGHT_DURATION)
  const i = segmentIndex(keys, t)
  const a = keys[i], b = keys[i + 1], duration = b[0] - a[0]
  const u = (t - a[0]) / duration, u2 = u * u, u3 = u2 * u
  const z = (2*u3-3*u2+1)*a[1] + (u3-2*u2+u)*(-a[2]*duration)
    + (-2*u3+3*u2)*b[1] + (u3-u2)*(-b[2]*duration)
  const rush = smooth(t, FINAL_RUSH_START, FINAL_RUSH_PEAK) * (1 - smooth(t, FINAL_RUSH_PEAK, 13.7))
  const routeIndex = segmentIndex(route, t)
  const [routeStart, fromX, fromY] = route[routeIndex]
  const [routeEnd, toX, toY] = route[routeIndex + 1]
  const move = THREE.MathUtils.smootherstep(t, routeStart, routeEnd)
  position.set(THREE.MathUtils.lerp(fromX, toX, move) * (mobile ? 0.55 : 1),
    THREE.MathUtils.lerp(fromY, toY, move), homeDistance + z)

  const viewIndex = segmentIndex(views, t)
  const [viewStart, fromYaw, fromMobileYaw, fromPitch] = views[viewIndex]
  const [viewEnd, toYaw, toMobileYaw, toPitch] = views[viewIndex + 1]
  const look = THREE.MathUtils.smootherstep(t, viewStart, viewEnd)
  rotation.set(
    THREE.MathUtils.degToRad(THREE.MathUtils.lerp(fromPitch, toPitch, look)),
    THREE.MathUtils.degToRad(THREE.MathUtils.lerp(mobile ? fromMobileYaw : fromYaw, mobile ? toMobileYaw : toYaw, look)),
    0, 'YXZ',
  )
  return {
    rush,
    fade: smooth(t, 0, 0.7) * (1 - smooth(t, BACKDROP_REVEAL_START, FLIGHT_DURATION - 0.2)),
    arrival: smooth(t, FINAL_RUSH_PEAK, FLIGHT_DURATION),
  }
}
