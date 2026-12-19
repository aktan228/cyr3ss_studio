import * as THREE from 'three'
import { ConvexHull } from 'three/addons/math/ConvexHull.js'

// Fracture pivots represent mass. The camera needs the visual centre of each
// asymmetric fragment instead. Measure the arrival silhouette once, in its
// final local frame, and translate the physical pivot by the inverse offset.
export function frameShardCenters(core, route) {
  const centers = route.targets.slice(0, 3)
  if (!core.shardOutlines) return centers
  const point = new THREE.Vector3()
  const scale = core.fractureAsset.getWorldScale(point).x
  return centers.map((target, i) => {
    const bounds = new THREE.Box3()
    for (const offset of core.shardOutlines[i].offsets) {
      point.copy(offset).applyQuaternion(core.shardFrames[i]).multiplyScalar(scale)
      bounds.expandByPoint(point)
    }
    bounds.getCenter(point)
    return target.clone().addScaledVector(route.turnSides[i], -point.x)
      .addScaledVector(route.up, -point.y)
  })
}

// A directional radius field in the arrival frame keeps both sides of a
// welded edge together. Store r * grad(scale) alongside scale so the shader
// can transport normals using the inverse transpose of the deformation.
export function shardProfile(id, direction, gradient) {
  const { x, y, z } = direction
  let delta
  if (id === 0) {
    // Wide, undercut basalt shoulder.
    delta = .049 * (x*x - y*y) - .031 * x*y + .022 * y
    gradient.set(.098*x - .031*y, -.098*y - .031*x + .022, 0)
  } else if (id === 1) {
    // Two offset mineral peaks.
    delta = .046 * (y*y - x*x) + .029 * x*y + .021 * x * (4*y*y - 1)
    gradient.set(-.092*x + .029*y + .021*(4*y*y - 1), .092*y + .029*x + .168*x*y, 0)
  } else {
    // Oblique graphite blade, thinning towards the back.
    delta = .076 * x*y - .034 * z*z + .024 * (x*x - y*y) + .018 * x
    gradient.set(.076*y + .048*x + .018, .076*x - .048*y, -.068*z)
  }
  gradient.addScaledVector(direction, -gradient.dot(direction))
  return Math.fround(delta)
}

// Build small proxies once, while the fragment assets are loading.
export function buildShardOutlines(surfaces, centers, frames) {
  const direction = new THREE.Vector3(), gradient = new THREE.Vector3()
  const inverse = frames?.map(q => q.clone().invert())
  const vertices = centers.map(() => new Map())
  for (const { geometry } of surfaces) {
    const positions = geometry.attributes.position
    const params = geometry.attributes.fractureParams
    const profile = frames && new THREE.BufferAttribute(new Float32Array(4 * positions.count), 4)
    if (profile) geometry.setAttribute('shardRelief', profile)
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i), y = positions.getY(i), z = positions.getZ(i)
      const id = Math.round(params.getZ(i))
      const points = vertices[id]
      let delta = 0
      if (profile) {
        direction.set(x, y, z).sub(centers[id]).normalize().applyQuaternion(frames[id])
        delta = shardProfile(id, direction, gradient)
        gradient.applyQuaternion(inverse[id])
        profile.setXYZW(i, gradient.x, gradient.y, gradient.z, delta)
      }
      const key = `${x},${y},${z}`
      if (!points.has(key)) points.set(key, new THREE.Vector3(x, y, z).lerp(centers[id], -delta))
    }
  }
  return vertices.map((points, id) => {
    const hull = new ConvexHull().setFromPoints([...points.values()])
    const indices = new Map()
    const offsets = [], edges = [], triangles = []
    const indexOf = vertex => {
      if (!indices.has(vertex)) {
        indices.set(vertex, offsets.length)
        offsets.push(vertex.point.clone().sub(centers[id]))
      }
      return indices.get(vertex)
    }
    for (const face of hull.faces) {
      let edge = face.edge
      triangles.push(indexOf(edge.tail()), indexOf(edge.head()), indexOf(edge.next.head()))
      do {
        const a = indexOf(edge.tail()), b = indexOf(edge.head())
        if (a < b) edges.push(a, b)
        edge = edge.next
      } while (edge !== face.edge)
    }
    return { offsets, edges, triangles, projected: offsets.map(() => new THREE.Vector2()) }
  })
}
