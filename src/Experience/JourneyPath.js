import * as THREE from 'three'
import { Config } from './Config.js'

const { clamp, lerp, smoothstep, smootherstep } = THREE.MathUtils
export const smooth = smoothstep
export const VISIT_STOPS = [0, 0.5, 0.7, 0.8, 1]
export const PATH_STOPS = [0, 0.26, 0.5, 0.7, 0.8, 1]

export function arrivalDistance(camera, targetIndex = 3) {
  const framingRadius = targetIndex < 3 ? 1.68 : 1.65
  return Math.max(4.4, framingRadius / (Math.tan(THREE.MathUtils.degToRad(Config.camera.fov / 2)) * Math.min(1, camera.instance.aspect) * 0.68))
}

export function arrivalDirection(index,approach,up) {
  return approach.clone()
}

export function createJourneyPath(camera) {
  const start = camera.instance.position.clone()
  const direction = start.clone().sub(camera.focus).normalize()
  const side = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.instance.quaternion)
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.instance.quaternion)
  const forward = direction.clone().negate()
  // The corridor has two real bends: right by 55 degrees, then left by 90.
  const headings = [forward,
    forward.clone().multiplyScalar(Math.cos(THREE.MathUtils.degToRad(55))).addScaledVector(side, Math.sin(THREE.MathUtils.degToRad(55))),
    forward.clone().multiplyScalar(Math.cos(THREE.MathUtils.degToRad(35))).addScaledVector(side, -Math.sin(THREE.MathUtils.degToRad(35))),
  ]
  headings.push(forward.clone())
  const targets = [forward.clone().multiplyScalar(30)]
  targets.push(targets[0].clone().addScaledVector(headings[1], 20).addScaledVector(up, 0.45))
  targets.push(targets[1].clone().addScaledVector(headings[2], 24).addScaledVector(up, -0.35))
  // Place SOCIALS closer and deeper below Asteroid 3 so the overhead dive
  // reaches near-90° with zero pullback and stays hidden from Asteroid 2.
  const instagramDistance = arrivalDistance(camera, 3)
  targets.push(targets[2].clone()
    .addScaledVector(headings[3], instagramDistance * 0.95 + 5.0)
    .addScaledVector(up, -(instagramDistance * 2.35 + 6.0)))
  const approachDirections = headings.map(heading => heading.clone().negate())
  const turnSides = headings.map(heading => new THREE.Vector3().crossVectors(heading, up).normalize())
  const extent = Math.max(24, camera.distance * Math.tan(THREE.MathUtils.degToRad(camera.instance.fov / 2)) * Math.max(1, camera.instance.aspect) * 2)
  const burstTargets = [
    side.clone().multiplyScalar(-extent).addScaledVector(up, extent * 0.6),
    side.clone().multiplyScalar(extent).addScaledVector(up, extent * 0.35),
    up.clone().multiplyScalar(-extent),
  ]
  const positions = [start, start.clone(), ...targets.map((target, index) => target.clone()
    .addScaledVector(arrivalDirection(index, approachDirections[index], up), arrivalDistance(camera, index)))]
  const focuses = [new THREE.Vector3(), new THREE.Vector3(), ...targets.map(target => target.clone())]
  const route = { start, direction, side, up, targets, burstTargets, approachDirections, turnSides, positions, focuses, ups: positions.map(() => up.clone()), homeDistance: camera.distance, aspect: camera.instance.aspect }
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
    if (i === 1) {
      // Keep the original arrival tangent that the SOCIALS shot follows.
      const chord = end.clone().sub(start)
      const outside = new THREE.Vector3().crossVectors(chord, up).normalize()
      if (outside.dot(start.clone().sub(targets[i])) < 0) outside.negate()
      c2.copy(start).lerp(end, .5).addScaledVector(outside, chord.length() * .42)
      c2.lerp(end, .31)
    }
    const curve = new THREE.CubicBezierCurve3(start, c1, c2, end)
    return { curve, near, far }
  })
  // Express both asteroid legs in seconds at the same nominal world speed.
  const second = 3.4 + route.arcs[0].curve.getLength() / 6.5
  const third = second + route.arcs[1].curve.getLength() / 6.5
  route.travelTimes = [0, 3.4, second, third, third + 1.44, third + 2.70, third + 3]
}

const gazeTurn = new THREE.Quaternion()
const outgoing = new THREE.Vector3()
const incoming = new THREE.Vector3()

// Single C-infinity quartic Bezier from Asteroid 3 over the top of Instagram to front:
// continues smoothly from Asteroid 2->3's arrival tangent, sweeps through a near-90°
// (~80-83°) overhead view without sharp corners, and settles monotonically into hero framing.
function statueArrivalPose(route, raw, position, focus, up) {
  const target = route.targets[3], start = route.positions[4], end = route.positions[5]
  const front = end.clone().sub(target).normalize(), vertical = route.up
  const distance = end.distanceTo(target)
  const startOffset = start.clone().sub(target)
  const startFront = startOffset.dot(front)
  const startHeight = Math.max(0.01, startOffset.dot(vertical))
  const startLateral = startOffset.clone()
    .addScaledVector(front, -startFront)
    .addScaledVector(vertical, -startHeight)

  const inTan = route.arcs?.[1]
    ? route.arcs[1].curve.getTangentAt(1).normalize()
    : target.clone().sub(start).normalize()
  const depDir = inTan.clone().addScaledVector(vertical, -0.18).normalize()
  const c0 = start
  const c1 = start.clone().addScaledVector(depDir, startOffset.length() * 0.34)
  const c2 = target.clone()
    .addScaledVector(front, -distance * 1.75)
    .addScaledVector(startLateral, -0.45)
    .addScaledVector(vertical, startHeight * 0.88)
  const c3 = target.clone()
    .addScaledVector(front, distance * 1.38)
    .addScaledVector(vertical, startHeight * 0.30)
  const c4 = end

  const u = THREE.MathUtils.lerp(raw, smooth(raw, 0, 1), 0.35)
  const v = 1 - u
  const b0 = v * v * v * v
  const b1 = 4 * v * v * v * u
  const b2 = 6 * v * v * u * u
  const b3 = 4 * v * u * u * u
  const b4 = u * u * u * u
  position.set(
    b0 * c0.x + b1 * c1.x + b2 * c2.x + b3 * c3.x + b4 * c4.x,
    b0 * c0.y + b1 * c1.y + b2 * c2.y + b3 * c3.y + b4 * c4.y,
    b0 * c0.z + b1 * c1.z + b2 * c2.z + b3 * c3.z + b4 * c4.z,
  )

  const offset = position.clone().sub(target)
  const y = offset.dot(vertical)
  const fCoord = offset.dot(front)
  const fromDir = route.focuses[4].clone().sub(start).normalize()
  const toDir = target.clone().sub(position).normalize()
  const gazeT = smooth(raw, 0, 0.50)
  gazeTurn.setFromUnitVectors(fromDir, toDir)
  const lookDir = fromDir.applyQuaternion(new THREE.Quaternion().slerp(gazeTurn, gazeT))
  focus.copy(position).addScaledVector(
    lookDir,
    THREE.MathUtils.lerp(start.distanceTo(route.focuses[4]), offset.length(), gazeT),
  )
  const projPhi = Math.atan2(y, fCoord)
  const orbitUp = vertical.clone().multiplyScalar(Math.cos(projPhi)).addScaledVector(front, -Math.sin(projPhi)).normalize()
  up.copy(route.ups[4]).lerp(orbitUp, gazeT).normalize()
  return position
}

export function journeyPose(route, progress, position, focus, up) {
  let index = 0
  while (index < PATH_STOPS.length - 2 && progress > PATH_STOPS[index + 1]) index++
  const raw = THREE.MathUtils.clamp((progress - PATH_STOPS[index]) / (PATH_STOPS[index + 1] - PATH_STOPS[index]), 0, 1)
  if (index === 4) return statueArrivalPose(route,raw,position,focus,up)
  // Spend more of each shot on the high angular speed departure. Recover
  // that time in open space, with an unchanged landing tangent.
  const hold = index === 2 ? .12 : index === 3 ? .16 : 0
  const arcTime = raw - hold * raw * (1 - raw) ** 2 * (1 + 7 * raw)
  if (index >= 2) {
    up.copy(route.ups[index]).lerp(route.ups[index + 1], arcTime).normalize()
    const { curve, near, far } = route.arcs[index - 2]
    const envelope = arcTime * arcTime * (1 - arcTime) ** 2
    const u = lerp(arcTime, smoothstep(arcTime, 0, 1), index === 2 ? .73 : .79)
      + envelope * (index === 2 ? -.38 : .46)
    // Blend arc-length pacing with the authored acceleration. Keep gaze
    // on its own clock, with only a small correction on the tighter bend.
    const correction = curve.getUtoTmapping(u) - u
    curve.getPoint(u + correction * (index === 2 ? .58 : .46), position)
    // Dip below the basalt shoulder, then crest the mineral ridge.
    // A quartic window preserves the endpoints and their tangents.
    const arcWeight = 16 * envelope * (1 - .36 * route.portrait)
    const lift = index === 2 ? -.94 : 1.23
    position.addScaledVector(route.up, lift * arcWeight * (1.38 - .76 * arcTime))
    position.addScaledVector(route.turnSides[index - 2], arcWeight * (arcTime - .5) * lift * 1.8)
    // The second turn is wider. Pick up its destination earlier, while
    // the near silhouette is still crossing the frame. Rewind retraces it.
    const lead = (index === 2 ? .024 : .063) * (1 - route.portrait * .42)
    // Hold the departing silhouette through the first lateral acceleration.
    // The shorter second shot acquires its target earlier on the same curve.
    const drag = (index === 2 ? .021 : .012) * (1 - .6 * route.portrait)
    const gaze = arcTime + .14 * correction - drag * Math.sin(Math.PI * arcTime * 2) * (1 - arcTime)
    const blend = smootherstep(gaze, index === 2 ? .03 : .015, .49 - lead)
    outgoing.subVectors(route.targets[index - 2], position).normalize()
    incoming.subVectors(route.targets[index - 1], position).normalize()
    const shoulder = Math.sin(Math.PI * arcTime) ** 2 * (index === 2 ? 1 : -1)
    focus.copy(outgoing).lerp(incoming, blend)
      .addScaledVector(route.up, shoulder * .034 - lift * arcWeight * .019)
      .addScaledVector(route.turnSides[index - 2], shoulder * (.025 - .017 * route.portrait)).normalize()
      .multiplyScalar(lerp(near, far, u)).add(position)
    return position
  }
  const flight = index === 1 ? THREE.MathUtils.lerp(raw, smooth(raw, 0, 1), 0.30) : THREE.MathUtils.smootherstep(raw, 0, 1)
  position.copy(route.positions[index]).lerp(route.positions[index + 1], flight)
  if (index === 1) position.addScaledVector(route.side, Math.sin(flight * Math.PI) * 0.12)
  focus.copy(route.focuses[index]).lerp(route.focuses[index + 1], flight)
  up.copy(route.ups[index]).lerp(route.ups[index + 1], flight).normalize()
  return position
}

