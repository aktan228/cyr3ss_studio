import * as THREE from 'three'
import { Config } from './Config.js'

export const smooth = (p, a, b) => THREE.MathUtils.smoothstep(p, a, b)
export const VISIT_STOPS = [0, 0.5, 0.7, 0.8, 0.9, 1]
export const PATH_STOPS = [0, 0.26, 0.5, 0.7, 0.8, 0.9, 1]

export function arrivalDistance(camera) {
  return Math.max(4.4, 1.5 / (Math.tan(THREE.MathUtils.degToRad(Config.camera.fov / 2)) * Math.min(1, camera.instance.aspect) * 0.68))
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
    forward.clone().multiplyScalar(Math.cos(THREE.MathUtils.degToRad(25))).addScaledVector(side, Math.sin(THREE.MathUtils.degToRad(25))),
  ]
  headings.push(forward.clone())
  const targets = [forward.clone().multiplyScalar(30)]
  targets.push(targets[0].clone().addScaledVector(headings[1], 20).addScaledVector(up, 0.45))
  targets.push(targets[1].clone().addScaledVector(headings[2], 24).addScaledVector(up, -0.35))
  targets.push(targets[2].clone().addScaledVector(headings[3], 22).addScaledVector(up, 0.6))
  // Place SOCIALS below the preceding corridor: we arrive from the sky,
  // rather than first climbing above the object in front of the viewer.
  targets.push(targets[3].clone().addScaledVector(headings[4], 26)
    .addScaledVector(up, -(arrivalDistance(camera)*1.5+2)))
  const approachDirections = headings.map(heading => heading.clone().negate())
  const turnSides = headings.map(heading => new THREE.Vector3().crossVectors(heading, up).normalize())
  const extent = Math.max(24, camera.distance * Math.tan(THREE.MathUtils.degToRad(camera.instance.fov / 2)) * Math.max(1, camera.instance.aspect) * 2)
  const burstTargets = [
    side.clone().multiplyScalar(-extent).addScaledVector(up, extent * 0.6),
    side.clone().multiplyScalar(extent).addScaledVector(up, extent * 0.35),
    up.clone().multiplyScalar(-extent),
  ]
  const distance = arrivalDistance(camera)
  const positions = [start, start.clone(), ...targets.map((target, index) => target.clone().addScaledVector(arrivalDirection(index,approachDirections[index],up), distance))]
  const focuses = [new THREE.Vector3(), new THREE.Vector3(), ...targets.map(target => target.clone())]
  return { start, direction, side, up, targets, burstTargets, approachDirections, turnSides, positions, focuses, ups: positions.map(() => up.clone()), homeDistance: camera.distance }
}

// Align directly above the target, dive on its vertical axis, then arc to front.
function statueArrivalPose(route, raw, position, focus, up) {
  const target=route.targets[4], start=route.positions[5], end=route.positions[6]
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
    focus.copy(route.focuses[5]).lerp(target,smooth(raw,0,.30))
    up.copy(route.ups[5]).lerp(topUp,THREE.MathUtils.smootherstep(raw,0,.48)).normalize()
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
  if (index === 5) return statueArrivalPose(route,raw,position,focus,up)
  const turning = index >= 2
  // Look down the next corridor first, then leave the viewing stop.
  const flight = turning ? THREE.MathUtils.smootherstep(raw, 0.18, 1) : THREE.MathUtils.smootherstep(raw, 0, 1)
  const look = turning ? smooth(raw, 0, 0.30) : flight
  position.copy(route.positions[index]).lerp(route.positions[index + 1], flight)
  const turnSide = turning ? route.turnSides[index - 2] : route.side
  const lateral = route.positions[index + 1].dot(turnSide) - route.positions[index].dot(turnSide)
  const bend = turning ? (Math.sign(lateral) || 1) * 1.4 : index === 1 ? 0.12 : 0
  position.addScaledVector(turnSide, Math.sin(flight * Math.PI) * bend)
  focus.copy(route.focuses[index]).lerp(route.focuses[index + 1], look)
  up.copy(route.ups[index]).lerp(route.ups[index + 1], flight).normalize()
  return position
}

