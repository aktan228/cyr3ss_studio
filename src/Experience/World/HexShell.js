import * as THREE from 'three'

// Dual of a subdivided icosahedron: shared corners meet without overlaps.
export function createHexShell() {
  const source = new THREE.IcosahedronGeometry(1, 3)
  const positions = source.getAttribute('position')
  const nodes = []
  const unique = new Map()
  const faces = []
  for (let i = 0; i < positions.count; i += 3) {
    const ids = []
    for (let j = 0; j < 3; j++) {
      const direction = new THREE.Vector3().fromBufferAttribute(positions, i + j).normalize()
      const key = direction.toArray().map(v => v.toFixed(5)).join(',')
      if (!unique.has(key)) {
        unique.set(key, nodes.length)
        nodes.push({ direction, corners: [] })
      }
      ids.push(unique.get(key))
    }
    const center = new THREE.Vector3()
    ids.forEach(id => center.add(nodes[id].direction))
    center.normalize()
    const faceId = faces.length
    faces.push(center)
    ids.forEach(id => nodes[id].corners.push(faceId))
  }
  source.dispose()
  const group = new THREE.Group()
  group.name = 'Hexagonal_Shell'
  const topMaterial = new THREE.MeshStandardMaterial({ color: 0x192330, roughness: 0.46, metalness: 0.58 })
  const sideMaterial = new THREE.MeshStandardMaterial({ color: 0x0c1523, roughness: 0.32, metalness: 0.7 })
  const tiles = nodes.map((node, index) => {
    const normal = node.direction
    const axis = Math.abs(normal.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)
    const tangent = new THREE.Vector3().crossVectors(axis, normal).normalize()
    const bitangent = new THREE.Vector3().crossVectors(normal, tangent)
    const ordered = node.corners.map(id => faces[id]).sort((a, b) => {
      return Math.atan2(a.dot(bitangent), a.dot(tangent)) - Math.atan2(b.dot(bitangent), b.dot(tangent))
    })
    const pivot = normal.clone().multiplyScalar(1.65)
    const rings = [[0.91, 1.65], [0.96, 1.625], [0.96, 1.485]].map(([inset, radius]) => {
      return ordered.map(corner => normal.clone().lerp(corner, inset).normalize().multiplyScalar(radius).sub(pivot))
    })
    const vertices = []
    const push = (...points) => points.forEach(point => vertices.push(point.x, point.y, point.z))
    const sides = ordered.length
    // Curved top face, bevel, side walls and closed inner face.
    for (let i = 0; i < sides; i++) push(new THREE.Vector3(), rings[0][i], rings[0][(i + 1) % sides])
    const topCount = vertices.length / 3
    for (let r = 0; r < rings.length - 1; r++) {
      for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides
        push(rings[r][i], rings[r + 1][i], rings[r + 1][j])
        push(rings[r][i], rings[r + 1][j], rings[r][j])
      }
    }
    const innerCenter = normal.clone().multiplyScalar(1.485).sub(pivot)
    for (let i = 0; i < sides; i++) push(innerCenter, rings[2][(i + 1) % sides], rings[2][i])
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
    geometry.addGroup(0, topCount, 0)
    geometry.addGroup(topCount, vertices.length / 3 - topCount, 1)
    geometry.computeVertexNormals()
    geometry.computeBoundingSphere()
    const tile = new THREE.Mesh(geometry, [topMaterial, sideMaterial])
    tile.name = (sides === 6 ? 'Hex_' : 'Pent_') + index
    tile.position.copy(pivot)
    tile.userData = { normal, rest: pivot, lift: 0, velocity: 0, sides }
    group.add(tile)
    return tile
  })
  return { group, tiles, materials: [topMaterial, sideMaterial] }
}
