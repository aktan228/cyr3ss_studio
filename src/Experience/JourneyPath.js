import * as THREE from 'three'
import { Config } from './Config.js'

const { smoothstep, smootherstep, clamp, lerp, degToRad } = THREE.MathUtils
export const smooth = smoothstep
export const VISIT_STOPS = [0, 0.5, 0.7, 0.8, 1]
export const PATH_STOPS = [0, 0.193, 0.5, 0.7, 0.8, 1]
const halfFov = Math.tan(degToRad(Config.camera.fov * .5))

export function arrivalDistance(camera, targetIndex = 3) {
  const aspect = camera.instance.aspect
  // Frame the widest silhouette against the short edge. Reserve space above
  // and below for the two projected labels in short landscape viewports.
  if (targetIndex === 3) return Math.max(6.8, 6.45 / aspect) * (1 + .045 * (1 - smoothstep(aspect, .55, .94)))
  const narrow = 1 - smoothstep(aspect, .58, 1.18)
  const occupancy = lerp(.67, .76, narrow) - .04 * smoothstep(aspect, 1.95, 2.65)
  return Math.max(5.25, [1.60, 1.65, 1.62][targetIndex] / (halfFov * Math.min(1, aspect) * occupancy))
}

export function arrivalDirection(index, approach) {
  return approach.clone()
}

export function createJourneyPath(camera) {
  const start = camera.instance.position.clone()
  const direction = start.clone().sub(camera.focus).normalize()
  const side = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.instance.quaternion)
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.instance.quaternion)
  const forward = direction.clone().negate()
  // The two offsets keep 03 clear of the silhouette at 01 in portrait and
  // past the chapter rail at 02 in short landscape. Keep the same world
  // coordinates through a resize, including while returning from inspection.
  const headings = [0, 47, -9, 0].map(degrees => forward.clone()
    .multiplyScalar(Math.cos(degToRad(degrees))).addScaledVector(side, Math.sin(degToRad(degrees))))
  const targets = [forward.clone().multiplyScalar(30)]
  targets.push(targets[0].clone().addScaledVector(headings[1], 23).addScaledVector(up, 2.1))
  targets.push(targets[1].clone().addScaledVector(headings[2], 24).addScaledVector(up, -3.2))
  targets.push(targets[2].clone().addScaledVector(headings[3], 25)
    .addScaledVector(up, -(arrivalDistance(camera) * 1.52 + 2)))
  const approachDirections = headings.map(heading => heading.clone().negate())
  const turnSides = headings.map(heading => new THREE.Vector3().crossVectors(heading, up).normalize())
  const extent = Math.max(24, camera.distance * halfFov * Math.max(1, camera.instance.aspect) * 2)
  const burstTargets = [
    side.clone().multiplyScalar(-extent).addScaledVector(up, extent * .6),
    side.clone().multiplyScalar(extent).addScaledVector(up, extent * .35),
    up.clone().multiplyScalar(-extent),
  ]
  const positions = [start, start.clone(), ...targets.map((target, i) => target.clone()
    .addScaledVector(approachDirections[i], arrivalDistance(camera, i)))]
  const focuses = [new THREE.Vector3(), new THREE.Vector3(), ...targets.map(target => target.clone())]
  const route = { start, direction, side, up, targets, burstTargets, approachDirections, turnSides,
    positions, focuses, ups: positions.map(() => up.clone()), homeDistance: camera.distance, aspect: camera.instance.aspect }
  refreshAsteroidArcs(route)
  return route
}

export function refreshAsteroidArcs(route) {
  const { positions, targets, turnSides, up, approachDirections } = route
  route.portrait = 1 - smoothstep(route.aspect, .52, 1.2)
  route.arcs = [0, 1].map(i => {
    const start = positions[i + 2], end = positions[i + 3]
    const near = start.distanceTo(targets[i]), far = end.distanceTo(targets[i + 1])
    const sign = i ? 1 : -1
    const side = turnSides[i], back = approachDirections[i]
    // Cross the sight line between the two bodies. Looking in the direction
    // of travel here would leave both rocks outside a phone's field of view.
    // Broader low sweep at 01, closer rising pass at 02. Retain lateral
    // clearance on phones where the lens starts farther from the rock.
    const span = lerp(i ? 7.65 : 9.65, i ? 9.95 : 10.3, route.portrait)
    const c1 = start.clone().addScaledVector(side, sign * span)
      .addScaledVector(back, -.36 * near).addScaledVector(up, sign * 2.15)
    const c2 = targets[i].clone().addScaledVector(side, sign * (2.6 + route.portrait * 2))
      .addScaledVector(back, i ? -6.55 : -5.35).addScaledVector(up, sign * (i ? 1.95 : 3.25))
    const curve = new THREE.CubicBezierCurve3(start, c1, c2, end)
    return { curve, near, far }
  })
  const start = positions[4], target = targets[3]
  const h = start.clone().sub(target).dot(up)
  const overhead = target.clone().addScaledVector(up, h)
  const c1 = start.clone().addScaledVector(turnSides[2], -10.4 - route.portrait * 4.2)
    .addScaledVector(approachDirections[2], -4)
  // A flat final tangent in the horizontal plane gives way to a vertical
  // velocity. The elevation curve below continues through this knot.
  route.descent = new THREE.CubicBezierCurve3(start, c1, overhead.clone(), overhead)
  route.altitude = h
  const second = 3.46 + route.arcs[0].curve.getLength() / 8.25
  const third = second + route.arcs[1].curve.getLength() / 8.25
  route.travelTimes = [0, 3.46, second, third, third + 1.78, third + 2.55, third + 3.96]
}

// Scratch space is shared by the synchronous samplers. No per-frame
// allocations, even when an inspection needs a second reference pose.
const outgoing = new THREE.Vector3()
const incoming = new THREE.Vector3()
const front = new THREE.Vector3()
const heading = new THREE.Vector3()

function socialPose(route, raw, position, focus, up) {
  const { targets, positions, altitude, up: vertical } = route
  const target = targets[3]
  front.subVectors(positions[5], target)
  const distance = front.length()
  front.divideScalar(distance)
  const crown = Math.min(.79 * distance, altitude * .87)
  const drop = altitude - crown
  if (raw <= .48) {
    const t = raw / .48
    const dolly = t * smoothstep(t, 0, .30)
    route.descent.getPoint(dolly, position)
    position.addScaledVector(vertical, -drop * .51 * t * t * t)
    // Aim independently from the dolly. A moving horizontal up vector
    // removes lookAt's vertical singularity and keeps the horizon stable.
    const acquire = smootherstep(t, .02, .38)
    heading.copy(route.approachDirections[2]).negate().lerp(incoming.copy(front).negate(), acquire)
    // During the handoff, steer toward the installation's actual bearing.
    // Fade this term before overhead, where a horizontal bearing is undefined.
    outgoing.subVectors(target, position)
    outgoing.addScaledVector(vertical, -outgoing.dot(vertical)).normalize()
    const track = smoothstep(t, .07, .23) * (1 - smoothstep(t, .4, .74))
    heading.lerp(outgoing, track * lerp(.72, .87, route.portrait)).normalize()
    const pitch = Math.PI * .5 * smoothstep(t, .022, 1)
      + lerp(.082, .19, route.portrait) * smoothstep(t, .08, .31) * (1 - smoothstep(t, .31, .70))
    const sin = Math.sin(pitch), cos = Math.cos(pitch)
    up.copy(vertical).multiplyScalar(cos).addScaledVector(heading, sin)
    focus.copy(heading).multiplyScalar(cos).addScaledVector(vertical, -sin)
      .multiplyScalar(lerp(positions[4].distanceTo(targets[2]), altitude - .51 * drop, t)).add(position)
  } else if (raw <= .9) {
    const t = (raw - .48) / .42
    // Cubic Hermite. Match the incoming derivative in seconds (1.78/.77)
    // and arrive at the crown at rest before the view pivots to the front.
    const y = .49 * (1 - smoothstep(t, 0, 1)) - 1.53 * .77 / 1.78 * t * (1 - t) ** 2
    position.copy(target).addScaledVector(vertical, crown + drop * y)
    focus.copy(target)
    up.copy(front).negate()
  } else {
    const t = (raw - .9) * 10
    const angle = Math.PI * .5 * (1 - smoothstep(t, 0, 1))
    const x = Math.cos(angle) * distance, y = Math.sin(angle) * crown
    position.copy(target).addScaledVector(front, x).addScaledVector(vertical, y)
    focus.copy(target)
    up.copy(vertical).multiplyScalar(x).addScaledVector(front, -y).normalize()
  }
  return position
}

export function journeyPose(route, progress, position, focus, up) {
  let index = 0
  while (index < PATH_STOPS.length - 2 && progress > PATH_STOPS[index + 1]) index++
  const clock = clamp((progress - PATH_STOPS[index]) / (PATH_STOPS[index + 1] - PATH_STOPS[index]), 0, 1)
  if (index === 4) return socialPose(route, clock, position, focus, up)
  // Spend more of each shot on the high angular speed departure. Recover
  // that time in open space, with an unchanged landing tangent.
  const hold = index === 2 ? .12 : index === 3 ? .16 : 0
  const raw = clock - hold * clock * (1 - clock) ** 2 * (1 + 7 * clock)
  up.copy(route.up)
  if (index >= 2) {
    const { curve, near, far } = route.arcs[index - 2]
    const envelope = raw * raw * (1 - raw) ** 2
    const u = lerp(raw, smoothstep(raw, 0, 1), index === 2 ? .73 : .79)
      + envelope * (index === 2 ? -.38 : .46)
    // Blend arc-length pacing with the authored acceleration. Keep gaze
    // on its own clock, with only a small correction on the tighter bend.
    const correction = curve.getUtoTmapping(u) - u
    curve.getPoint(u + correction * (index === 2 ? .58 : .46), position)
    // Dip below the basalt shoulder, then crest the mineral ridge.
    // A quartic window preserves the endpoints and their tangents.
    const arcWeight = 16 * envelope * (1 - .36 * route.portrait)
    const lift = index === 2 ? -.94 : 1.23
    position.addScaledVector(route.up, lift * arcWeight * (1.38 - .76 * raw))
    position.addScaledVector(route.turnSides[index - 2], arcWeight * (raw - .5) * lift * 1.8)
    // The second turn is wider. Pick up its destination earlier, while
    // the near silhouette is still crossing the frame. Rewind retraces it.
    const lead = (index === 2 ? .024 : .063) * (1 - route.portrait * .42)
    // Hold the departing silhouette through the first lateral acceleration.
    // The shorter second shot acquires its target earlier on the same curve.
    const drag = (index === 2 ? .021 : .012) * (1 - .6 * route.portrait)
    const gaze = raw + .14 * correction - drag * Math.sin(Math.PI * raw * 2) * (1 - raw)
    const blend = smootherstep(gaze, index === 2 ? .03 : .015, .49 - lead)
    outgoing.subVectors(route.targets[index - 2], position).normalize()
    incoming.subVectors(route.targets[index - 1], position).normalize()
    const shoulder = Math.sin(Math.PI * raw) ** 2 * (index === 2 ? 1 : -1)
    focus.copy(outgoing).lerp(incoming, blend)
      .addScaledVector(route.up, shoulder * .034 - lift * arcWeight * .019)
      .addScaledVector(route.turnSides[index - 2], shoulder * (.025 - .017 * route.portrait)).normalize()
      .multiplyScalar(lerp(near, far, u)).add(position)
    return position
  }
  // Follow the escaping crust while it still has apparent mass. The
  // asymmetric ease carries the camera through the wake of the first shard
  // and leaves a longer, quieter glide at the end of the shot.
  const chase = 1 - (1 - raw) ** 3 * (1 + 3 * raw)
  const flight = index ? lerp(chase, smoothstep(raw, 0, 1), .16) : 0
  position.copy(route.positions[index]).lerp(route.positions[index + 1], flight)
  focus.copy(route.focuses[index]).lerp(route.focuses[index + 1], flight)
  if (index === 1) {
    const bow = Math.sin(flight * Math.PI)
    const span = lerp(1, .68, route.portrait)
    position.addScaledVector(route.side, bow * 2.25 * span).addScaledVector(route.up, -.82 * bow)
    // A shallow rising follow-through after the pressure wave.
    position.addScaledVector(route.up, .61 * bow * bow * (2 * flight - 1))
    const followExit = smootherstep(raw, .035, .31) * (1 - smootherstep(raw, .32, .60))
    focus.addScaledVector(route.side, (bow * 1.24 + followExit * .44) * span)
      .addScaledVector(route.up, -.22 * bow + followExit * .16)
  }
  return position
}

