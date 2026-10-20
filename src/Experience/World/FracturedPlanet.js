import * as THREE from 'three'

// Three closed, independently pivoted solids. Every shared edge samples the same
// field; only a narrow expansion joint separates the assembled continents.
const TAU = Math.PI * 2
const tilt = new THREE.Euler(0.12, 0, -0.28)
const clamp = THREE.MathUtils.clamp
const mix = THREE.MathUtils.lerp

function hash(x, y, z) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295
}

function noise(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z)
  let fx = x - ix, fy = y - iy, fz = z - iz
  fx *= fx * (3 - 2 * fx); fy *= fy * (3 - 2 * fy); fz *= fz * (3 - 2 * fz)
  return mix(mix(mix(hash(ix, iy, iz), hash(ix + 1, iy, iz), fx),
    mix(hash(ix, iy + 1, iz), hash(ix + 1, iy + 1, iz), fx), fy),
  mix(mix(hash(ix, iy, iz + 1), hash(ix + 1, iy, iz + 1), fx),
    mix(hash(ix, iy + 1, iz + 1), hash(ix + 1, iy + 1, iz + 1), fx), fy), fz)
}

function elevation(n) {
  const continental = noise(n.x * 3.1 + 17, n.y * 3.1, n.z * 3.1)
  const ridge = 1 - Math.abs(noise(n.x * 12, n.y * 12 + 9, n.z * 12) * 2 - 1)
  const fine = noise(n.x * 39, n.y * 39, n.z * 39 + 3)
  // Keep the small C3 landing area stable without flattening the whole hemisphere.
  const badge = 1 - THREE.MathUtils.smoothstep(n.z, 0.952, 0.995)
  return (0.15 * (continental - 0.42) + 0.09 * ridge ** 7 + 0.014 * fine) * badge
}

function bounds(phi) {
  const fault = Math.sin(phi * 3 + 0.6) * 0.047 + Math.sin(phi * 7 - 1) * 0.018
    + Math.sin(phi * 17) * 0.005
  return [-Math.PI / 2, -0.315 + fault, 0.395 + fault * 1.15, Math.PI / 2]
}

function mineralTexture(size) {
  const data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    // Periodic coordinates avoid seams even on the large cut faces.
    const a = x / size * TAU, b = y / size * TAU
    const px = Math.cos(a) * 5, py = Math.sin(a) * 5
    const pz = Math.cos(b) * 5 + Math.sin(b) * 3
    const broad = noise(px, py, pz)
    const grain = noise(px * 5, py * 5, pz * 5)
    const vein = Math.pow(1 - Math.abs(noise(px * 2, py * 2, pz * 2) * 2 - 1), 14)
    const value = clamp(Math.round(80 + broad * 85 + grain * 45 - vein * 65), 0, 255)
    const i = (y * size + x) * 4
    data[i] = value; data[i + 1] = value; data[i + 2] = value; data[i + 3] = 255
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

function gridGeometry(columns, rows, sample, inside = false) {
  const p = [], uv = [], colors = [], indices = []
  const position = new THREE.Vector3(), color = new THREE.Color()
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= columns; i++) {
    const u = i / columns, v = j / rows
    sample(u, v, position, color)
    p.push(position.x, position.y, position.z)
    colors.push(color.r, color.g, color.b)
    uv.push(u * 12, v * 6)
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < columns; i++) {
    const a = j * (columns + 1) + i, b = a + 1, c = a + columns + 1, d = c + 1
    if (inside) indices.push(a, c, b, b, c, d)
    else indices.push(a, b, c, b, d, c)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

export function createFracturedPlanet({ compact = false } = {}) {
  const group = new THREE.Group()
  group.name = 'CYR3S_Three_Continents'
  const texture = mineralTexture(compact ? 256 : 512)
  const outer = new THREE.MeshStandardMaterial({
    color: 0x8293aa, vertexColors: true, metalness: 0.18, roughness: 0.94,
    map: texture, bumpMap: texture, bumpScale: 0.010,
  })
  const cut = new THREE.MeshStandardMaterial({
    color: 0x64778c, vertexColors: true, metalness: 0.46, roughness: 0.73,
    bumpMap: texture, bumpScale: 0.009,
  })
  const inner = new THREE.MeshStandardMaterial({
    color: 0x162e48, vertexColors: true, metalness: 0.65, roughness: 0.52,
    bumpMap: texture, bumpScale: 0.006,
  })
  const seamMaterial = new THREE.MeshBasicMaterial({ color: 0x138aff, toneMapped: false })
  const shardsMaterial = new THREE.MeshStandardMaterial({ color: 0x43556b, roughness: 0.92, metalness: 0.15, flatShading: true })
  const detailsMaterial = new THREE.MeshStandardMaterial({ color: 0x627a92, metalness: 0.7, roughness: 0.48 })
  const columns = compact ? 128 : 224
  const rows = compact ? 32 : 56
  const direction = new THREE.Vector3()
  const surfaces = [], pieces = []
  const rockColor = new THREE.Color()

  const spherical = (phi, latitude, radius, output) => output.set(
    Math.sin(phi) * Math.cos(latitude), Math.sin(latitude), Math.cos(phi) * Math.cos(latitude)
  ).multiplyScalar(radius).applyEuler(tilt)

  for (let part = 0; part < 3; part++) {
    const piece = new THREE.Group()
    piece.name = ['Continent_01_South', 'Continent_02_Equator', 'Continent_03_North'][part]
    const center = new THREE.Vector3(0, [-0.95, 0.05, 1.02][part], 0).applyEuler(tilt)
    const normal = new THREE.Vector3([-0.2, 0.45, 0.18][part], [-1, 0.08, 1][part], [0.15, 0.8, -0.1][part]).applyEuler(tilt).normalize()
    piece.position.copy(center)
    piece.userData = { rest: center, normal, lift: 0, assemblyRotation: new THREE.Euler(-normal.y * 0.28, normal.x * 0.32, normal.y * 0.14) }

    const outerGeometry = gridGeometry(columns, rows, (u, v, p, color) => {
      const phi = u * TAU, edges = bounds(phi)
      const low = edges[part] + (part > 0 ? 0.0045 : 0)
      const high = edges[part + 1] - (part < 2 ? 0.0045 : 0)
      const latitude = mix(low, high, v)
      spherical(phi, latitude, 1, direction)
      const h = elevation(direction)
      p.copy(direction).multiplyScalar(1.70 + h).sub(center)
      const tone = noise(direction.x * 11 + 40, direction.y * 11, direction.z * 11)
      const strata = Math.pow(0.5 + 0.5 * Math.sin(direction.y * 125 + tone * 6), 10)
      const shade = 0.31 + tone * 0.31 + h * 2.0 - strata * 0.065
      color.setRGB(shade * 0.87, shade * 0.94, shade)
    })
    const surface = new THREE.Mesh(outerGeometry, outer)
    surface.name = 'Continental_Crust'
    piece.add(surface)
    surfaces.push(surface)

    const insideGeometry = gridGeometry(columns, Math.max(12, rows / 2), (u, v, p, color) => {
      const phi = u * TAU, edges = bounds(phi)
      const latitude = mix(edges[part] + (part > 0 ? 0.0045 : 0), edges[part + 1] - (part < 2 ? 0.0045 : 0), v)
      spherical(phi, latitude, 1, direction)
      p.copy(direction).multiplyScalar(0.065).sub(center)
      color.setRGB(0.45, 0.55, 0.7)
    }, true)
    piece.add(new THREE.Mesh(insideGeometry, inner))

    for (const edge of [part, part + 1]) {
      if (edge === 0 || edge === 3) continue
      const isLower = edge === part
      const wall = gridGeometry(columns, compact ? 16 : 28, (u, v, p, color) => {
        const phi = u * TAU
        const latitude = bounds(phi)[edge] + (isLower ? 0.0045 : -0.0045)
        spherical(phi, latitude, 1, direction)
        const radius = mix(0.065, 1.70 + elevation(direction), v)
        p.copy(direction).multiplyScalar(radius).sub(center)
        const field = noise(direction.x * 24 + radius * 5, direction.y * 24, direction.z * 24)
        const strata = 0.5 + 0.5 * Math.sin(radius * 118 + field * 3)
        const tone = 0.24 + strata * 0.18 + field * 0.14
        color.setRGB(tone * 0.8, tone * 0.91, tone)
      }, !isLower)
      const mesh = new THREE.Mesh(wall, cut)
      mesh.name = 'Solid_Fracture_Face'
      piece.add(mesh)

      // Thin blue energy vein recessed below the crust, not a bright outline.
      const points = []
      for (let i = 0; i <= columns; i++) {
        const phi = i / columns * TAU
        spherical(phi, bounds(phi)[edge] + (isLower ? 0.0046 : -0.0046), 1.666, direction)
        points.push(direction.clone().sub(center))
      }
      const path = new THREE.CatmullRomCurve3(points)
      const vein = new THREE.Mesh(new THREE.TubeGeometry(path, columns, 0.0028, 3, false), seamMaterial)
      vein.name = 'Recessed_Energy_Vein'
      piece.add(vein)
    }

    // Small service anchors establish scale. Instancing keeps these in one draw.
    const anchorCount = compact ? 52 : 104
    const anchors = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), detailsMaterial, anchorCount)
    const dummy = new THREE.Object3D(), axis = new THREE.Vector3(0, 0, 1)
    for (let i = 0; i < anchorCount; i++) {
      const phi = i * 2.399963 + part
      const edges = bounds(phi)
      const t = 0.06 + hash(i, part, 31) * 0.88
      spherical(phi, mix(edges[part], edges[part + 1], t), 1, direction)
      dummy.position.copy(direction).multiplyScalar(1.707 + elevation(direction)).sub(center)
      dummy.quaternion.setFromUnitVectors(axis, direction)
      dummy.scale.set(0.008 + hash(i, part, 2) * 0.016, 0.021 + hash(i, part, 4) * 0.038, 0.009)
      dummy.updateMatrix()
      anchors.setMatrixAt(i, dummy.matrix)
      rockColor.setScalar(0.35 + hash(i, part, 5) * 0.5)
      anchors.setColorAt(i, rockColor)
    }
    anchors.computeBoundingSphere()
    piece.add(anchors)

    // Angular mineral outcrops add a second physical scale; one draw per continent.
    const shardCount = compact ? 360 : 1100
    const shards = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), shardsMaterial, shardCount)
    shards.name = 'Instanced_Mineral_Strata'
    for (let i = 0; i < shardCount; i++) {
      const phi = i * 2.3999632297 + part * 1.7
      const edges = bounds(phi)
      const t = 0.012 + hash(i, part, 87) * 0.976
      spherical(phi, mix(edges[part], edges[part + 1], t), 1, direction)
      const badgeMask = 1 - THREE.MathUtils.smoothstep(direction.z, 0.95, 0.993)
      const size = (0.005 + Math.pow(hash(i, part, 90), 4) * 0.043) * badgeMask
      dummy.position.copy(direction).multiplyScalar(1.699 + elevation(direction)).sub(center)
      dummy.quaternion.setFromUnitVectors(axis, direction)
      dummy.rotateZ(hash(i, part, 89) * TAU)
      dummy.scale.set(size, size * (1.2 + hash(i, part, 91) * 2.5), size * 0.5)
      dummy.updateMatrix()
      shards.setMatrixAt(i, dummy.matrix)
      rockColor.setScalar(0.5 + hash(i, part, 92) * 0.7)
      shards.setColorAt(i, rockColor)
    }
    shards.computeBoundingSphere()
    piece.add(shards)
    piece.userData.surface = surface
    pieces.push(piece)
    group.add(piece)
  }

  return { group, pieces, surfaces, materials: [outer, cut, inner, seamMaterial, detailsMaterial, shardsMaterial], textures: [texture] }
}
