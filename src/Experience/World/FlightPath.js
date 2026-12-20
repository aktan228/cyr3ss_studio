import * as THREE from 'three'

const { clamp, lerp, smootherstep, degToRad } = THREE.MathUtils
const FRAME_STEP = .65
export const FLIGHT_DURATION = 7.8
export const BACKDROP_REVEAL_START = 3.5
export const RINGED_PLANET_VIEW_TIME = 4.68
export const LANDING_START = 5.2
export const LANDING_LEVEL_START = 6.45
export const LENS_TRAVEL = 2.6

// The same continuously varying layout drives the camera and the real models.
// A portrait tablet and a narrow browser window need the same composition.
export const flightWidth = aspect => smootherstep(aspect, .43, 1.4)
export const flightScale = width => lerp(.62, 1, width)

// Uniform cubic B-spline control points, one per 650ms. A point shapes an
// arc, it isn't a stop. The sightline anticipates the next translation.
//                  x     y      z      yaw   pitch   bank
const course = [
  /* lead-in */ [ -6,  -2.0,  400,      9,   10,    -3.4 ],
  /* sand    */ [ -5,  -1.4,  387,      8,    9,    -3.0 ],
                [ -3,  -1.0,  365,      1,    6,    -1.6 ],
                [  2,  -2.0,  320,     -7,   -5,     1.4 ],
  /* copper  */ [  9,  -2.6,  276,    -11,  -10,     3.8 ],
                [  4,   0.6,  222,      4,    2,     1.0 ],
  /* mineral */ [ -9,   1.5,  170,     12,   10,    -3.8 ],
  /* ice     */ [ -1,  -1.5,  129,    -16,  -13,    -0.4 ],
                [  6,   3.5,   97,      9,    3,     4.1 ],
  /* belt    */ [ -7,  11.0,   65,     20,   30,     2.0 ],
  /* descent */ [ -4,   3.5,   25,     -2,   -2,    -2.1 ],
                [  1.55, 1.65,   8.3,    0,    0,    -.94 ],
  /* rest    */ [  0,   0,      0,      0,    0,     0   ],
                [  0,   0,      0,      0,    0,     0   ],
                [  0,   0,      0,      0,    0,     0   ],
]

export function flightPose(time, homeDistance, position, rotation, mobile = false, aspect = mobile ? 390 / 844 : 1.6, out = {}) {
  const t = clamp(time, 0, FLIGHT_DURATION)
  const width = flightWidth(aspect)
  const lateral = lerp(.25, 1, width)
  const frame = t / FRAME_STEP
  const i = Math.min(course.length - 4, Math.floor(frame))
  const u = frame - i
  const u2 = u * u, u3 = u2 * u
  const a = (1 - u) ** 3 / 6
  const b = (4 - 6 * u2 + 3 * u3) / 6
  const c = (1 + 3 * u + 3 * u2 - 3 * u3) / 6
  const d = u3 / 6
  const value = axis => a * course[i][axis] + b * course[i + 1][axis]
    + c * course[i + 2][axis] + d * course[i + 3][axis]

  // Initial timing and object passes are independent of the responsive HOME
  // distance. Only the deceleration lane absorbs the extra portrait clearance.
  position.set(value(0) * lateral, value(1),
    value(2) + homeDistance * smootherstep(t, 5, 7.15))

  const focus = smootherstep(t, LANDING_START, LANDING_LEVEL_START)
  const pitch = -Math.atan2(position.y, Math.hypot(position.z, position.x))
  const yaw = Math.atan2(position.x, position.z)
  rotation.set(lerp(degToRad(value(4)), pitch, focus),
    lerp(degToRad(value(3)) * lateral, yaw, focus), degToRad(value(5)) * lerp(.68, 1, width), 'YXZ')

  // Let the foreground streaks lead the widening lens by a fraction of
  // a second. Pull them back before the engraving crosses the frame.
  const surge = smootherstep(t, .15, 2.6) * (1 - smootherstep(t, 3.6, 6.55))
  out.rush = smootherstep(t, .12, 2.32) * (1 - smootherstep(t, 3.45, 6.06))
  const settle = smootherstep(t, 5.35, 6.35) * (1 - smootherstep(t, 6.35, FLIGHT_DURATION))
  // Let the lens settle a little ahead of the final positional stop.
  out.lensOffset = surge * LENS_TRAVEL + lerp(.27, .38, width) * settle * (1 - smootherstep(t, 6.5, 7.55))
  out.fade = 1 - smootherstep(t, 4.85, 6.6)
  out.arrival = smootherstep(t, 5.4, FLIGHT_DURATION)
  return out
}
