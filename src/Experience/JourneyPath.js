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
    const chord = end.clone().sub(start)
    const outside = new THREE.Vector3().crossVectors(chord, up).normalize()
    if (outside.dot(start.clone().sub(targets[i])) < 0) outside.negate()
    // Single-sided arc avoids wide S-curve detours around Asteroids 1 and 2
    // while keeping clean clearance and the arrival tangent into Asteroid 3.
    const control = start.clone().lerp(end, .5).addScaledVector(outside, chord.length() * .38)
    const curve = new THREE.QuadraticBezierCurve3(start, control, end)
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

// Capture a dynamic overhead arrival starting directly from the user's current
// orbited camera pose around Asteroid 3 — zero flying back to the default start.
export function buildDynamicStatueArrival(route, camera, pivot) {
  const target = route.targets[3]
  const end = route.positions[5]
  const vertical = route.up
  const front = end.clone().sub(target).normalize()
  const distance = end.distanceTo(target)
  const start = camera.position.clone()
  const startOffset = start.clone().sub(target)
  const startHeight = Math.max(0.01, startOffset.dot(vertical))
  const startLateral = startOffset.clone()
    .addScaledVector(front, -startOffset.dot(front))
    .addScaledVector(vertical, -startHeight)
  const c2 = target.clone()
    .addScaledVector(front, -distance * 1.75)
    .addScaledVector(startLateral, -0.45)
    .addScaledVector(vertical, startHeight * 0.88)
  const depDir = c2.clone().sub(start).normalize().addScaledVector(vertical, 0.14).normalize()
  const c1 = start.clone().addScaledVector(depDir, startOffset.length() * 0.34)
  // Sidestep c1 cleanly around Asteroid 3 if the camera started on its far side.
  const obstacle = route.targets[2]
  if (obstacle) {
    const safeRadius = 3.55
    const chord = c2.clone().sub(start)
    const chordLenSq = Math.max(1e-6, chord.lengthSq())
    const pt = new THREE.Vector3(), diff = new THREE.Vector3(), perp = new THREE.Vector3()
    for (let iter = 0; iter < 4; iter++) {
      let worstPen = 0, worstS = 0.5
      const pushDir = new THREE.Vector3()
      for (let k = 1; k <= 12; k++) {
        const s = k / 16
        const inv = 1 - s
        pt.copy(start).multiplyScalar(inv * inv)
          .addScaledVector(c1, 2 * inv * s)
          .addScaledVector(c2, s * s)
        diff.subVectors(pt, obstacle)
        const pen = safeRadius - diff.length()
        if (pen > worstPen) {
          worstPen = pen
          worstS = s
          perp.copy(diff).addScaledVector(chord, -diff.dot(chord) / chordLenSq)
          if (perp.lengthSq() > 1e-4) pushDir.copy(perp).normalize()
          else pushDir.crossVectors(chord, vertical).normalize()
        }
      }
      if (worstPen <= 0.01) break
      c1.addScaledVector(pushDir, (worstPen + 0.25) / Math.max(0.25, 2 * worstS * (1 - worstS)))
    }
  }
  const fromDir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).normalize()
  return {
    start,
    c1,
    fromDir,
    fromDist: pivot ? Math.max(1, start.distanceTo(pivot)) : start.distanceTo(route.focuses[4]),
    up: camera.up.clone().normalize(),
  }
}

// Single C-infinity quartic Bezier from Asteroid 3 over the top of Instagram to front:
// continues smoothly from Asteroid 2->3's arrival tangent (or directly from the
// user's orbited camera pose when route.dynamicArrival is set), sweeps through a
// near-90° (~80-83°) overhead view without sharp corners, and settles monotonically
// into hero framing.
function statueArrivalPose(route, raw, position, focus, up) {
  const dyn = route.dynamicArrival
  const target = route.targets[3], start = dyn ? dyn.start : route.positions[4], end = route.positions[5]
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
  const c1 = dyn ? dyn.c1 : start.clone().addScaledVector(depDir, startOffset.length() * 0.34)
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
  const fromDir = dyn ? dyn.fromDir.clone() : route.focuses[4].clone().sub(start).normalize()
  const fromDist = dyn ? dyn.fromDist : start.distanceTo(route.focuses[4])
  const startUp = dyn ? dyn.up : route.ups[4]
  const toDir = target.clone().sub(position).normalize()
  const gazeT = smooth(raw, 0, 0.50)
  gazeTurn.setFromUnitVectors(fromDir, toDir)
  const lookDir = fromDir.applyQuaternion(new THREE.Quaternion().slerp(gazeTurn, gazeT))
  focus.copy(position).addScaledVector(
    lookDir,
    THREE.MathUtils.lerp(fromDist, offset.length(), gazeT),
  )
  const projPhi = Math.atan2(y, fCoord)
  const orbitUp = vertical.clone().multiplyScalar(Math.cos(projPhi)).addScaledVector(front, -Math.sin(projPhi)).normalize()
  up.copy(startUp).lerp(orbitUp, gazeT).normalize()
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
    // Gentle vertical phrasing only, keeping the main single-sided arc clean.
    const arcWeight = 16 * envelope * (1 - .36 * route.portrait)
    const lift = index === 2 ? -.22 : .28
    position.addScaledVector(route.up, lift * arcWeight * (1.38 - .76 * arcTime))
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

