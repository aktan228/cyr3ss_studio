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

// Build small proxies once, while the fragment assets are loading.
export function buildShardOutlines(surfaces, centers) {
  const vertices = centers.map(() => new Map())
  for (const { geometry } of surfaces) {
    const positions = geometry.attributes.position
    const params = geometry.attributes.fractureParams
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i), y = positions.getY(i), z = positions.getZ(i)
      const points = vertices[Math.round(params.getZ(i))]
      const key = `${x},${y},${z}`
      if (!points.has(key)) points.set(key, new THREE.Vector3(x, y, z))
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
