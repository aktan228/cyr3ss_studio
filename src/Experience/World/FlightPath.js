import * as THREE from 'three'

const ORBIT_TIME = 2.65
const MERCURY_APPROACH = 2.45
const MERCURY_EXIT = 9.3
export const FLIGHT_DURATION = 13.1 + ORBIT_TIME
export const BACKDROP_REVEAL_START = 10.15 + ORBIT_TIME
export const MERCURY_ARC_START = 3.7
export const MERCURY_ARC_END = 6.5
export const MERCURY_PLACEMENT = ['Mercury', 6, 28, 8, -12, 245, 5]
export const COMMERCE_PLACEMENT = ['Commerce', 7, -22, -7, 10, 145, 5]
// Time, remaining distance, forward speed. Hermite joins preserve velocity.
const keys = [[0, 360, 12], [1.8, 322, 28], [3.8, 269, 32], [6.0, 169, 39],
  [8.0, 110, 28], [9.5, 72, 28], [10.8, 39, 29], [FLIGHT_DURATION - ORBIT_TIME, 0, 0]]
// Each waypoint lies on the near side of its planet, before the new course begins.
// Alongside the distance keys: lateral position, height, desktop yaw, mobile yaw, pitch.
const courses = [
  [0, 0, 0, 0, 0], [0, 0, 0, 0, 0],
  [13, -3, -17, -5, -9], // Mercury
  [-6, 4, 16, 5, 8], // Commerce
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

export function flightPose(time, homeDistance, position, rotation, mobile = false, aspect = mobile ? 390 / 844 : 1.6) {
  const elapsed = THREE.MathUtils.clamp(time, 0, FLIGHT_DURATION)
  const t = elapsed - ORBIT_TIME * THREE.MathUtils.smootherstep(elapsed, 3.0, MERCURY_EXIT)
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
  const lookTime = Math.min(t + 0.18, FLIGHT_DURATION - ORBIT_TIME)
  const view = segmentAt(lookTime)
  const viewProgress = (lookTime - keys[view][0]) / (keys[view + 1][0] - keys[view][0])
  const { degToRad } = THREE.MathUtils
  rotation.set(degToRad(courseValue(view, viewProgress, 4)),
    degToRad(courseValue(view, viewProgress, mobile ? 3 : 2)), 0, 'YXZ')
  if (elapsed > MERCURY_APPROACH && elapsed < MERCURY_EXIT) {
    const layout = mobile ? 3 : 2
    const [, , , , y, z, mercuryRadius] = MERCURY_PLACEMENT
    const centerX = MERCURY_PLACEMENT[layout]
    const ease = THREE.MathUtils.smootherstep
    const towardsCommerceX = COMMERCE_PLACEMENT[layout] - centerX
    const towardsCommerceZ = COMMERCE_PLACEMENT[5] - z
    const commerceDistance = Math.hypot(towardsCommerceX, towardsCommerceZ)
    const radius = Math.min(commerceDistance * 0.7,
      Math.max(23, mercuryRadius * 1.17 / (Math.tan(Math.PI / 8) * aspect)))
    // The straight leg to Commerce is tangent to the far side of Mercury's arc.
    const exitAngle = Math.atan2(towardsCommerceX, towardsCommerceZ) + Math.PI * 2
      - Math.acos(radius / commerceDistance)
    const startAngle = 0.10
    const orbitRate = (exitAngle - startAngle) / (MERCURY_ARC_END - MERCURY_ARC_START)
    const angle = startAngle + orbitRate * (Math.min(elapsed, MERCURY_ARC_END) - MERCURY_ARC_START)
    const exitTime = Math.max(0, elapsed - MERCURY_ARC_END)
    const exitDistance = orbitRate * radius * exitTime + 4.5 * exitTime ** 2
    const orbitX = centerX + radius * Math.sin(angle) + Math.cos(exitAngle) * exitDistance
    const orbitZ = z + radius * Math.cos(angle) - Math.sin(exitAngle) * exitDistance
    const orbitY = y + 2.5 + (radius * Math.tan(degToRad(30)) - 2.5) * ease(elapsed, 3.2, 5.1)
    const approach = ease(elapsed, MERCURY_APPROACH, MERCURY_ARC_START)
    const pathBlend = approach * (1 - ease(elapsed, 7.82, MERCURY_EXIT))
    const { lerp } = THREE.MathUtils
    position.set(lerp(position.x, orbitX, pathBlend), lerp(position.y, orbitY, pathBlend),
      lerp(position.z, orbitZ, pathBlend))

    const holdMercury = 1 - ease(elapsed, mobile ? 5.95 : 5.65, 8.55)
    const dx = centerX - position.x, dz = position.z - z
    // Continue from the unwrapped orbit angle on exit. atan2 would jump
    // from +π to −π once Mercury moves across the rear of the camera.
    const releaseYaw = exitAngle + orbitRate * 0.32 * (1 - Math.exp(-exitTime / 0.32))
    const mercuryYaw = elapsed <= MERCURY_ARC_END ? -Math.atan2(dx, dz) : releaseYaw
    const exitYaw = exitAngle - Math.PI / 2
    rotation.y = lerp(rotation.y, lerp(exitYaw, mercuryYaw, holdMercury), pathBlend)
    rotation.x = lerp(rotation.x, Math.atan2(y - position.y, Math.hypot(dx, dz)) * holdMercury, pathBlend)
  }
  return {
    rush: smooth(t, 1.2, 6.0) * (1 - smooth(elapsed, 3, MERCURY_ARC_START) * (1 - smooth(elapsed, 6.4, 7.8)))
      * (1 - smooth(elapsed, 8.2 + ORBIT_TIME, FLIGHT_DURATION - 0.3)),
    fade: smooth(elapsed, 0, 0.7) * (1 - smooth(elapsed, BACKDROP_REVEAL_START, FLIGHT_DURATION - 0.2)),
    arrival: smooth(elapsed, 9.7 + ORBIT_TIME, FLIGHT_DURATION),
  }
}
