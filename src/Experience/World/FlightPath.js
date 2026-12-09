import * as THREE from 'three'

const ORBIT_TIME = 2.65
const COMMERCE_APPROACH = 2.45
const COMMERCE_EXIT = 9.3
const FORWARD_DURATION = 13.1
const BASE_FLIGHT_DURATION = FORWARD_DURATION + ORBIT_TIME
const LANDING_EXTENSION = 0.75
const RINGED_PLANET_COURSE_KEY = 9.5
const FINAL_APPROACH_KEY = 10.8
const COMMERCE_PATH_END = 6.5
export const COMMERCE_ARC_START = 3.7
export const COMMERCE_ARC_END = 5.5
const ORBIT_TIME_SAVED = COMMERCE_PATH_END - COMMERCE_ARC_END
const RING_VIEW_PATH_TIME = RINGED_PLANET_COURSE_KEY + ORBIT_TIME
const LANDING_PATH_START = FINAL_APPROACH_KEY + ORBIT_TIME
const LANDING_BRAKE_START = 14.55
const BACKDROP_PATH_START = 10.15 + ORBIT_TIME
export const RINGED_PLANET_VIEW_TIME = RING_VIEW_PATH_TIME - ORBIT_TIME_SAVED
export const LANDING_START = LANDING_PATH_START - ORBIT_TIME_SAVED
export const LANDING_LEVEL_START = 14.76 - ORBIT_TIME_SAVED
export const FLIGHT_DURATION = BASE_FLIGHT_DURATION + LANDING_EXTENSION - ORBIT_TIME_SAVED
export const BACKDROP_REVEAL_START = BACKDROP_PATH_START - ORBIT_TIME_SAVED
export const COMMERCE_PLACEMENT = ['Commerce', 7, 28, 8, -12, 245, 5]
export const MERCURY_PLACEMENT = ['Mercury', 6, -22, -7, 10, 145, 5]
export const RINGED_PLANET_PLACEMENT = { desktopX: -36, mobileX: -14, y: 16, z: 50 }
// Time, remaining distance, forward speed. Hermite joins preserve velocity.
const keys = [[0, 360, 12], [1.8, 322, 28], [3.8, 269, 32], [6.0, 169, 39],
  [8.0, 110, 28], [RINGED_PLANET_COURSE_KEY, 72, 28], [FINAL_APPROACH_KEY, 39, 29], [FORWARD_DURATION, 0, 0]]
// Each waypoint lies on the near side of its planet, before the new course begins.
// Alongside the distance keys: lateral position, height, desktop yaw, mobile yaw, pitch.
const courses = [
  [0, 0, 0, 0, 0], [0, 0, 0, 0, 0],
  [13, -3, -17, -5, -9], // Commerce
  [-6, 4, 16, 5, 8], // Mercury
  [13, -4, -17, -5, -8], // Ice Planet Blink
  [-12, 5, 22, 9, 12], // Ringed planet
  [0, 0, 0, 0, 0], [0, 0, 0, 0, 0],
]
const smooth = (t, a, b) => THREE.MathUtils.smoothstep(t, a, b)
const segmentAt = t => keys.findIndex(([time], index) => index > 0 && t <= time) - 1

export function landingElevation(time, mobile) {
  const { degToRad, smootherstep } = THREE.MathUtils
  return degToRad(mobile ? 21 : 25) * (1 - smootherstep(time, LANDING_LEVEL_START, FLIGHT_DURATION))
}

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
  const { clamp, degToRad, lerp, smootherstep } = THREE.MathUtils
  const flightTime = clamp(time, 0, FLIGHT_DURATION)
  // Advance the authored route clock only during Commerce's arc, then
  // resume its original pace for the exit to Mercury and the final descent.
  const pathTime = flightTime + ORBIT_TIME_SAVED * smootherstep(flightTime, COMMERCE_ARC_START, COMMERCE_ARC_END)
  const elapsed = pathTime - LANDING_EXTENSION * smootherstep(flightTime, LANDING_BRAKE_START - ORBIT_TIME_SAVED, FLIGHT_DURATION)
  const t = elapsed - ORBIT_TIME * THREE.MathUtils.smootherstep(elapsed, 3.0, COMMERCE_EXIT)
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
  const lookTime = Math.min(t + 0.18, FORWARD_DURATION)
  const view = segmentAt(lookTime)
  const viewProgress = (lookTime - keys[view][0]) / (keys[view + 1][0] - keys[view][0])
  rotation.set(degToRad(courseValue(view, viewProgress, 4)),
    degToRad(courseValue(view, viewProgress, mobile ? 3 : 2)), 0, 'YXZ')
  if (elapsed > COMMERCE_APPROACH && elapsed < COMMERCE_EXIT) {
    const layout = mobile ? 3 : 2
    const [, , , , y, z, commerceRadius] = COMMERCE_PLACEMENT
    const centerX = COMMERCE_PLACEMENT[layout]
    const ease = THREE.MathUtils.smootherstep
    const towardsMercuryX = MERCURY_PLACEMENT[layout] - centerX
    const towardsMercuryZ = MERCURY_PLACEMENT[5] - z
    const mercuryDistance = Math.hypot(towardsMercuryX, towardsMercuryZ)
    const radius = Math.min(mercuryDistance * 0.7,
      Math.max(23, commerceRadius * 1.17 / (Math.tan(Math.PI / 8) * aspect)))
    // Use the tangent toward Mercury as the baseline for the departure curve.
    const exitAngle = Math.atan2(towardsMercuryX, towardsMercuryZ) + Math.PI * 2
      - Math.acos(radius / mercuryDistance)
    const startAngle = 0.10
    const orbitRate = (exitAngle - startAngle) / (COMMERCE_PATH_END - COMMERCE_ARC_START)
    const angle = startAngle + orbitRate * (Math.min(elapsed, COMMERCE_PATH_END) - COMMERCE_ARC_START)
    const exitTime = Math.max(0, elapsed - COMMERCE_PATH_END)
    const exitSpeed = orbitRate * radius
    const accelerationRamp = 0.33
    const rampTime = accelerationRamp * -Math.expm1(-exitTime / accelerationRamp)
    const exitDistance = exitSpeed * exitTime + 9 * (0.5 * exitTime ** 2 - accelerationRamp * (exitTime - rampTime))
    // Keep the orbit's inward curvature at the join, then let it flatten
    // gradually as the camera heads toward Mercury.
    const bendScale = 1 + (exitTime / 1.45) ** 2
    const bendAcceleration = radius * orbitRate ** 2
    const exitBend = 0.5 * bendAcceleration * exitTime ** 2 / bendScale
    const orbitX = centerX + radius * Math.sin(angle) + Math.cos(exitAngle) * exitDistance - Math.sin(exitAngle) * exitBend
    const orbitZ = z + radius * Math.cos(angle) - Math.sin(exitAngle) * exitDistance - Math.cos(exitAngle) * exitBend
    const orbitY = y + 2.5 + (radius * Math.tan(degToRad(30)) - 2.5) * ease(elapsed, 3.2, 5.1)
    const approach = ease(elapsed, COMMERCE_APPROACH, COMMERCE_ARC_START)
    const pathBlend = approach * (1 - ease(elapsed, 7.82, COMMERCE_EXIT))
    position.set(lerp(position.x, orbitX, pathBlend), lerp(position.y, orbitY, pathBlend),
      lerp(position.z, orbitZ, pathBlend))

    const holdCommerce = 1 - ease(elapsed, COMMERCE_PATH_END - 0.22, COMMERCE_PATH_END + 1.80)
    const dx = centerX - position.x, dz = position.z - z
    // Continue from the unwrapped orbit angle on exit. atan2 would jump
    // from +π to −π once Commerce moves across the rear of the camera.
    const releaseYaw = exitAngle + orbitRate * 0.32 * (1 - Math.exp(-exitTime / 0.32))
    const commerceYaw = elapsed <= COMMERCE_PATH_END ? -Math.atan2(dx, dz) : releaseYaw
    const bendSpeed = bendAcceleration * exitTime / bendScale ** 2
    const forwardSpeed = exitSpeed + 9 * (exitTime - rampTime)
    const exitYaw = exitAngle - Math.PI / 2 + Math.atan2(bendSpeed, forwardSpeed)
    rotation.y = lerp(rotation.y, lerp(exitYaw, commerceYaw, holdCommerce), pathBlend)
    rotation.x = lerp(rotation.x, Math.atan2(y - position.y, Math.hypot(dx, dz)) * holdCommerce, pathBlend)
  }
  // Limit the climb at the belt, then ease onto the descending sightline to C3.
  const climb = smootherstep(pathTime, 9.45, 12.05)
  const descentHeight = position.z * Math.tan(landingElevation(flightTime, mobile))
  const beltApproachHeight = 3.85 + homeDistance * Math.tan(landingElevation(LANDING_LEVEL_START, mobile))
  const transitionWidth = 0.8
  const overlap = Math.max(0, transitionWidth - Math.abs(descentHeight - beltApproachHeight))
  const height = Math.min(descentHeight, beltApproachHeight) - overlap ** 2 / (4 * transitionWidth)
  position.y += height * climb
  if (mobile) {
    // Clear the nearby edge of the belt at the lower height on narrow screens.
    const beltEntry = smootherstep(pathTime, 11.45, 11.95)
      * (1 - smootherstep(pathTime, 12.12, 12.85))
    position.x -= 0.7 * beltEntry
    position.x += 6 * smootherstep(pathTime, 11.95, 12.9)
      * (1 - smootherstep(pathTime, 13.55, 14.45))
  }

  if (pathTime > 11.35 && flightTime < LANDING_START) {
    const { desktopX, mobileX, y, z } = RINGED_PLANET_PLACEMENT
    const dx = position.x - (mobile ? mobileX : desktopX)
    const dz = position.z - z
    const ringFocus = smootherstep(pathTime, 11.35, RING_VIEW_PATH_TIME)
    rotation.x = lerp(rotation.x, Math.atan2(y - position.y, Math.hypot(dx, dz)), ringFocus)
    rotation.y = lerp(rotation.y, Math.atan2(dx, dz), ringFocus)
  }

  const lookAtC3 = smootherstep(pathTime, RING_VIEW_PATH_TIME, LANDING_PATH_START)
  // Keep C3 below the frame at the start of the descent, then tilt toward it.
  const lookAboveC3 = degToRad(28) * (1 - smootherstep(flightTime, LANDING_START, LANDING_LEVEL_START))
  rotation.x = lerp(rotation.x,
    -Math.atan2(position.y, Math.hypot(position.x, position.z)) + lookAboveC3, lookAtC3)
  rotation.y = lerp(rotation.y, Math.atan2(position.x, position.z), lookAtC3)

  return {
    rush: smooth(t, 1.2, 6.0) * (1 - smooth(elapsed, 3, COMMERCE_ARC_START) * (1 - smooth(elapsed, 6.4, 7.8)))
      * (1 - smooth(elapsed, 8.2 + ORBIT_TIME, BASE_FLIGHT_DURATION - 0.3)),
    fade: smooth(elapsed, 0, 0.7) * (1 - smooth(elapsed, BACKDROP_PATH_START, BASE_FLIGHT_DURATION - 0.2)),
    arrival: smooth(elapsed, 9.7 + ORBIT_TIME, BASE_FLIGHT_DURATION),
  }
}
