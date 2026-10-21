import * as THREE from 'three'
import { createPlanetLogo } from './PlanetLogo.js'

// Attach the existing dimensional brand mark to the initial visible hemisphere.
// Parenting to the body keeps the badge on its surface during the HOME spin.
export function mountPlanetLogo(body, homeQuaternion, worldRadius) {
  body.updateWorldMatrix(true, false)
  const center = body.localToWorld(body.geometry.boundingSphere.center.clone())
  const outward = new THREE.Vector3(0, 0, 1).applyQuaternion(homeQuaternion)
  const ray = new THREE.Raycaster(center.clone().addScaledVector(outward, worldRadius * 3), outward.clone().negate())
  const hit = ray.intersectObject(body, false)[0]
  const point = hit ? hit.point : center.clone().addScaledVector(outward, worldRadius)
  const inverse = body.matrixWorld.clone().invert()
  const localOutward = outward.clone().transformDirection(inverse)
  const localUp = new THREE.Vector3(0, 1, 0).applyQuaternion(homeQuaternion).transformDirection(inverse)
  const right = new THREE.Vector3().crossVectors(localUp, localOutward).normalize()
  const up = new THREE.Vector3().crossVectors(localOutward, right).normalize()
  const logo = createPlanetLogo()
  const worldScale = worldRadius * 0.58
  const bodyScale = body.matrixWorld.getMaxScaleOnAxis()
  logo.group.scale.setScalar(worldScale / bodyScale)
  logo.group.position.copy(body.worldToLocal(point.clone())).addScaledVector(localOutward, worldRadius * 0.015 / bodyScale)
  logo.group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, localOutward))
  body.add(logo.group)
  return logo
}
