import * as THREE from 'three'
import { Config } from './Config.js'

export const smooth = (p, a, b) => THREE.MathUtils.smoothstep(p, a, b)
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
  // Place SOCIALS below the preceding corridor: we arrive from the sky,
  // rather than first climbing above the object in front of the viewer.
  targets.push(targets[2].clone().addScaledVector(headings[3], 26)
    .addScaledVector(up, -(arrivalDistance(camera)*1.5+2)))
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
  const route = { start, direction, side, up, targets, burstTargets, approachDirections, turnSides, positions, focuses, ups: positions.map(() => up.clone()), homeDistance: camera.distance }
  refreshAsteroidArcs(route)
  return route
}

export function refreshAsteroidArcs(route) {
  route.arcs = [2, 3].map(index => {
    const start = route.positions[index], end = route.positions[index + 1]
    const chord = end.clone().sub(start)
    const outside = new THREE.Vector3().crossVectors(chord, route.up).normalize()
    if (outside.dot(start.clone().sub(route.focuses[index])) < 0) outside.negate()
    const control = start.clone().lerp(end, 0.5).addScaledVector(outside, chord.length() * 0.42)
    const curve = new THREE.QuadraticBezierCurve3(start, control, end)
    const from = route.focuses[index].clone().sub(start)
    const to = route.focuses[index + 1].clone().sub(end)
    const near = from.length(), far = to.length()
    const turn = new THREE.Quaternion().setFromUnitVectors(from.normalize(), to.normalize())
    return { curve, from, turn, near, far }
  })
  // Express both asteroid legs in seconds at the same nominal world speed.
  const second = 3.4 + route.arcs[0].curve.getLength() / 6.5
  const third = second + route.arcs[1].curve.getLength() / 6.5
  route.travelTimes = [0, 3.4, second, third, third + 1.05, third + 1.95, third + 3]
}

const gazeTurn = new THREE.Quaternion()
const tangent = new THREE.Vector3()

// Align directly above the target, dive on its vertical axis, then arc to front.
function statueArrivalPose(route, raw, position, focus, up) {
  const target=route.targets[3], start=route.positions[4], end=route.positions[5]
  const front=end.clone().sub(target).normalize(), vertical=route.up
  const distance=end.distanceTo(target)
  const availableHeight=start.clone().sub(target).dot(vertical)
  const height=Math.min(1.3+distance*.65, Math.max(2.4,availableHeight))
  const high=target.clone().addScaledVector(vertical,availableHeight)
  const crown=target.clone().addScaledVector(vertical,height)
  // At exactly 90 degrees, world-up is parallel to sight. A horizontal up
  // vector keeps lookAt stable; it rotates continuously during the front arc.
  const topUp=front.clone().negate()
  if(raw<=.48) {
    position.copy(start).lerp(high,THREE.MathUtils.smootherstep(raw,.18,.48))
    focus.copy(route.focuses[4]).lerp(target,smooth(raw,0,.30))
    up.copy(route.ups[4]).lerp(topUp,THREE.MathUtils.smootherstep(raw,0,.48)).normalize()
  } else if(raw<=.90) {
    // No lateral offset and no oblique view during the dive.
    position.copy(high).lerp(crown,THREE.MathUtils.smootherstep(raw,.48,.90))
    focus.copy(target)
    up.copy(topUp)
  } else {
    const descend=THREE.MathUtils.smootherstep(raw,.90,1)
    const angle=Math.PI*.5*(1-descend)
    const horizontal=Math.cos(angle)*distance, altitude=Math.sin(angle)*height
    position.copy(target).addScaledVector(front,horizontal).addScaledVector(vertical,altitude)
    focus.copy(target)
    up.copy(vertical).multiplyScalar(horizontal).addScaledVector(front,-altitude).normalize()
  }
  return position
}

export function journeyPose(route, progress, position, focus, up) {
  let index = 0
  while (index < PATH_STOPS.length - 2 && progress > PATH_STOPS[index + 1]) index++
  const raw = THREE.MathUtils.clamp((progress - PATH_STOPS[index]) / (PATH_STOPS[index + 1] - PATH_STOPS[index]), 0, 1)
  if (index === 4) return statueArrivalPose(route,raw,position,focus,up)
  if (index >= 2) {
    const { curve, from, turn, near, far } = route.arcs[index - 2]
    const u = THREE.MathUtils.lerp(raw, smooth(raw, 0, 1), 0.65)
    curve.getPointAt(u, position)
    const lead = Math.sin(Math.PI * u) ** 2
    curve.getTangentAt(u + lead * 0.065, tangent)
    gazeTurn.identity().slerp(turn, u)
    focus.copy(from).applyQuaternion(gazeTurn).lerp(tangent, lead * 0.18).normalize()
      .multiplyScalar(THREE.MathUtils.lerp(near, far, u)).add(position)
    up.copy(route.ups[index]).lerp(route.ups[index + 1], u).normalize()
    return position
  }
  const flight = index === 1 ? THREE.MathUtils.lerp(raw, smooth(raw, 0, 1), 0.30) : THREE.MathUtils.smootherstep(raw, 0, 1)
  position.copy(route.positions[index]).lerp(route.positions[index + 1], flight)
  if (index === 1) position.addScaledVector(route.side, Math.sin(flight * Math.PI) * 0.12)
  focus.copy(route.focuses[index]).lerp(route.focuses[index + 1], flight)
  up.copy(route.ups[index]).lerp(route.ups[index + 1], flight).normalize()
  return position
}

