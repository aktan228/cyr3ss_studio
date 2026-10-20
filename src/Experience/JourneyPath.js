import * as THREE from 'three'

export const smooth = (p, a, b) => THREE.MathUtils.smoothstep(p, a, b)
export const VISIT_STOPS = [0, 0.5, 0.75, 1]
export const PATH_STOPS = [0, 0.26, 0.5, 0.75, 1]

export function arrivalDistance(camera) {
  return Math.max(4.4, 1.5 / (Math.tan(THREE.MathUtils.degToRad(camera.instance.fov / 2)) * Math.min(1, camera.instance.aspect) * 0.68))
}

export function createJourneyPath(camera) {
  const start = camera.instance.position.clone()
  const direction = start.clone().sub(camera.focus).normalize()
  const side = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.instance.quaternion)
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.instance.quaternion)
  const targets = [
    direction.clone().multiplyScalar(-30).addScaledVector(side, -1.8).addScaledVector(up, 0.65),
    direction.clone().multiplyScalar(-44).addScaledVector(side, 1.8).addScaledVector(up, -0.35),
    direction.clone().multiplyScalar(-58).addScaledVector(side, -0.7).addScaledVector(up, 0.5),
  ]
  const extent = Math.max(24, camera.distance * Math.tan(THREE.MathUtils.degToRad(camera.instance.fov / 2)) * Math.max(1, camera.instance.aspect) * 2)
  const burstTargets = [
    side.clone().multiplyScalar(-extent).addScaledVector(up, extent * 0.6),
    side.clone().multiplyScalar(extent).addScaledVector(up, extent * 0.35),
    up.clone().multiplyScalar(-extent),
  ]
  const distance = arrivalDistance(camera)
  const positions = [start, start.clone(), ...targets.map(target => target.clone().addScaledVector(direction, distance))]
  const focuses = [new THREE.Vector3(), new THREE.Vector3(), ...targets.map(target => target.clone())]
  return { start, direction, side, up, targets, burstTargets, positions, focuses, ups: positions.map(() => up.clone()), homeDistance: camera.distance }
}

export function journeyPose(route, progress, position, focus, up) {
  let index = 0
  while (index < PATH_STOPS.length - 2 && progress > PATH_STOPS[index + 1]) index++
  const t = smooth(progress, PATH_STOPS[index], PATH_STOPS[index + 1])
  position.copy(route.positions[index]).lerp(route.positions[index + 1], t)
  // A small arc passes beside each outgoing fragment, rather than through it.
  const lateral = route.positions[index + 1].dot(route.side) - route.positions[index].dot(route.side)
  const bend = index > 1 ? (Math.sign(lateral) || 1) * 0.95 : index === 1 ? 0.12 : 0
  position.addScaledVector(route.side, Math.sin(t * Math.PI) * bend)
  focus.copy(route.focuses[index]).lerp(route.focuses[index + 1], t)
  up.copy(route.ups[index]).lerp(route.ups[index + 1], t).normalize()
  return position
}
