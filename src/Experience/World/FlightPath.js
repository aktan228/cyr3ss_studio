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
const segmentAt = t => keys.findIndex(([time], index) => index > 0 && t <= time) - 1

// Meet each bend with the same curvature on both sides. The lateral speed
// still changes direction there, but the turn no longer eases to a dead stop.
const courseCurves = courses.map((course, i) => course.map((value, axis) => {
  const previous = courses[i - 1]?.[axis]
  const next = courses[i + 1]?.[axis]
  if (previous === undefined || next === undefined || previous === value || next === value) return 0
  const before = keys[i][0] - keys[i - 1][0]
  const after = keys[i + 1][0] - keys[i][0]
  return 2 * ((next - value) / after - (value - previous) / before) / (before + after)
}))

function distanceAcceleration(i, atEnd) {
  const [start, from, speedFrom] = keys[i]
  const [end, to, speedTo] = keys[i + 1]
  const duration = end - start
  const acceleration = (6 * (to - from) / duration + 4 * speedFrom + 2 * speedTo) / duration
  return atEnd ? (6 * (from - to) / duration - 2 * speedFrom - 4 * speedTo) / duration : acceleration
}

const distanceCurves = keys.map((_, i) => {
  if (i === 0) return distanceAcceleration(0, false)
  if (i === keys.length - 1) return 0
  return (distanceAcceleration(i - 1, true) + distanceAcceleration(i, false)) / 2
})

// Adjust only acceleration, preserving position and speed at both ends.
function curvatureCorrection(u, duration, from, to) {
  const remaining = 1 - u
  return 0.5 * (duration * u * remaining) ** 2 * (from * remaining + to * u)
}

function courseValue(i, u, axis) {
  const duration = keys[i + 1][0] - keys[i][0]
  return THREE.MathUtils.lerp(courses[i][axis], courses[i + 1][axis], THREE.MathUtils.smootherstep(u, 0, 1))
    + curvatureCorrection(u, duration, courseCurves[i][axis], courseCurves[i + 1][axis])
}

export function flightPose(time, homeDistance, position, rotation, mobile = false) {
  const t = THREE.MathUtils.clamp(time, 0, FLIGHT_DURATION)
  const i = segmentAt(t)
  const a = keys[i], b = keys[i + 1], duration = b[0] - a[0]
  const u = (t - a[0]) / duration, u2 = u * u, u3 = u2 * u
  const z = (2*u3-3*u2+1)*a[1] + (u3-2*u2+u)*(-a[2]*duration)
    + (-2*u3+3*u2)*b[1] + (u3-u2)*(-b[2]*duration)
    + curvatureCorrection(u, duration,
      distanceCurves[i] - distanceAcceleration(i, false), distanceCurves[i + 1] - distanceAcceleration(i, true))
  position.set(courseValue(i, u, 0) * (mobile ? 0.48 : 1),
    courseValue(i, u, 1) * (mobile ? 0.65 : 1), homeDistance + z)
  // The gaze starts turning a moment before the camera changes course.
  const lookTime = Math.min(t + 0.18, FLIGHT_DURATION)
  const view = segmentAt(lookTime)
  const viewProgress = (lookTime - keys[view][0]) / (keys[view + 1][0] - keys[view][0])
  const { degToRad } = THREE.MathUtils
  rotation.set(degToRad(courseValue(view, viewProgress, 4)),
    degToRad(courseValue(view, viewProgress, mobile ? 3 : 2)), 0, 'YXZ')
  return {
    rush: smooth(t, 1.2, 6.0) * (1 - smooth(t, 8.2, FLIGHT_DURATION - 0.3)),
    fade: smooth(t, 0, 0.7) * (1 - smooth(t, BACKDROP_REVEAL_START, FLIGHT_DURATION - 0.2)),
    arrival: smooth(t, 9.7, FLIGHT_DURATION),
  }
}
