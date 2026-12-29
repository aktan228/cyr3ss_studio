import * as THREE from 'three'

const { smoothstep, lerp } = THREE.MathUtils
const TAU = Math.PI * 2

// Weld for topology only. The original UV islands and split normals survive.
// Sixteen bits per axis give a unique key for the physical vertices of the GLB.
function seamTopology(geometry, regions) {
  const { position } = geometry.attributes
  const index = geometry.index.array
  const welded = new Uint32Array(position.count)
  const keys = new Map(), open = new Map()
  const stride = position.count
  for (let i = 0; i < stride; i++) {
    const key = Math.round(position.getX(i) * 32768) * 4294967296 +
      Math.round(position.getY(i) * 32768) * 65536 + Math.round(position.getZ(i) * 32768)
    if (!keys.has(key)) keys.set(key, i)
    welded[i] = keys.get(key)
  }
  const mainEdges = new Uint8Array(stride), minorEdges = new Uint8Array(stride)
  const pairs = []
  for (let i = 0; i < index.length; i++) {
    const next = i % 3 === 2 ? i - 2 : i + 1
    const a = welded[index[i]], b = welded[index[next]]
    const key = Math.min(a, b) * stride + Math.max(a, b)
    const other = open.get(key)
    if (other === undefined) open.set(key, i)
    else {
      open.delete(key)
      if (regions && regions[Math.floor(i / 3)] !== regions[Math.floor(other / 3)]) {
        minorEdges[a] = minorEdges[b] = 255
        pairs.push(i, other)
      }
    }
  }
  for (const i of open.values()) {
    const next = i % 3 === 2 ? i - 2 : i + 1
    mainEdges[welded[index[i]]] = mainEdges[welded[index[next]]] = 255
    pairs.push(i)
  }
  return { welded, mainEdges, minorEdges, pairs }
}

// All three large fragments are present from the very first frame. Their
// unpaired edges are exactly the joints to the crumbling part of the shell.
export function markFractureEdges(geometry) {
  const ids = geometry.attributes.fractureParams, index = geometry.index.array
  const regions = new Uint8Array(index.length / 3)
  for (let i = 0; i < regions.length; i++) regions[i] = ids.getZ(index[i * 3])
  const { welded, mainEdges, minorEdges } = seamTopology(geometry, regions)
  const faults = new Uint8Array(welded.length * 2)
  for (let i = 0; i < welded.length; i++) {
    const k = welded[i]
    faults[i * 2] = mainEdges[k] || minorEdges[k]
  }
  geometry.setAttribute('fault', new THREE.Uint8BufferAttribute(faults, 2, true))
}

// Perturb matching cut and shell vertices in rest space with the same field.
// Keep the displacement shallow near the middle, where the sign is inlaid.
export function sculptCrust(geometry, radius, home) {
  const position = geometry.attributes.position
  const p = new THREE.Vector3()
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i).divideScalar(radius).applyQuaternion(home)
    const { x, y, z } = p
    const relief = Math.sin(11 * x + 3 * y + 13 * z) * Math.cos(8 * y - 9 * z)
      + 0.54 * Math.sin(25 * y + 22 * x) * Math.cos(20 * z + 9 * y)
      + 0.21 * Math.cos(42 * x - 61 * z + 23 * y)
    // Broad terraced basins break the limb. Mask the engraving and avoid
    // moving the deep interior. Identical coordinates share a displacement.
    const ridge = Math.sin(5*x - 3*y + 4*z) * Math.cos(6*y + 2*x - z)
    const shelf = smoothstep(ridge, .14, .64) - .64 * smoothstep(-ridge, .21, .75)
    const amount = (.011 * relief + .012 * shelf * (1 - smoothstep(z, .54, .86)))
      * smoothstep(p.lengthSq(), 0.6, 0.98) * (1 - 0.8 * smoothstep(z, 0.72, 0.95))
    position.setXYZ(i, position.getX(i) * (1 + amount), position.getY(i) * (1 + amount), position.getZ(i) * (1 + amount))
  }
  geometry.computeBoundingSphere()
}

// Split a surface mesh into plates around shared Voronoi sites. Varying site
// spacing slightly produces unequal plate areas, then skirts seal exposed edges.
export function createPlateCenters() {
  const centers = []
  for (let band = 0; band < 18; band++) {
    const latitude = ((band + .5) / 18 - .5) * Math.PI
    const count = Math.max(5, Math.round(21 * Math.cos(latitude)))
    for (let i = 0; i < count; i++) {
      const lon = TAU * (i + .38 * (band % 2) + .21 * Math.sin(i * 23 + band)) / count
      const lat = latitude + Math.cos(latitude) * .096 * Math.sin(lon * 3 - latitude * 2)
      centers.push(new THREE.Vector3(Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon)))
    }
  }
  return centers
}

export function buildPlates(source, frame, compact = false, sharedCenters = null) {
  const centers = sharedCenters || createPlateCenters()
  const { position, normal, uv } = source.attributes
  const fCenter = source.attributes.fractureCenter
  const fAxis = source.attributes.fractureAxis
  const fParams = source.attributes.fractureParams
  const hasFracture = Boolean(fCenter && fAxis && fParams)
  const index = source.index.array, home = frame.clone().invert()
  const regions = new Uint8Array(index.length / 3), area = new Uint16Array(centers.length)
  const dir = new THREE.Vector3(), tmp = new THREE.Vector3()
  for (let i = 0; i < index.length; i += 3) {
    dir.fromBufferAttribute(position, index[i])
      .add(tmp.fromBufferAttribute(position, index[i + 1]))
      .add(tmp.fromBufferAttribute(position, index[i + 2])).normalize().applyQuaternion(home)
    let id = 0, best = -Infinity
    for (let k = 0; k < centers.length; k++) {
      const score = centers[k].dot(dir)
      if (score > best) { id = k; best = score }
    }
    regions[i / 3] = id
    area[id]++
  }

  const { welded, pairs, mainEdges, minorEdges } = seamTopology(source, regions)
  const count = index.length + pairs.length * 4 + (compact ? index.length : 0)
  const points = new Float32Array(count * 3), normals = new Float32Array(count * 3)
  const texcoords = new Float32Array(count * 2), faults = new Uint8Array(count * 2)
  const ids = new Uint8Array(count), sides = new Uint8Array(count), masses = new Uint8Array(count)
  const fcOut = hasFracture ? new Float32Array(count * 3) : null
  const faOut = hasFracture ? new Float32Array(count * 3) : null
  const fpOut = hasFracture ? new Float32Array(count * 3) : null
  const faces = new Uint32Array(index.length * (compact ? 2 : 1) + pairs.length * 6)
  const mass = area.map(n => Math.min(255, Math.round(255 * Math.sqrt(n / 220))))
  let cursor = 0
  const cache = new Map()
  function vertex(i, id, layer) {
    const key = (id * position.count + i) * 4 + layer
    if (compact && cache.has(key)) return cache.get(key)
    const v = cursor++
    if (compact) cache.set(key, v)
    points[3 * v] = position.getX(i)
    points[3 * v + 1] = position.getY(i)
    points[3 * v + 2] = position.getZ(i)
    normals[3 * v] = normal.getX(i)
    normals[3 * v + 1] = normal.getY(i)
    normals[3 * v + 2] = normal.getZ(i)
    texcoords[2 * v] = uv.getX(i)
    texcoords[2 * v + 1] = uv.getY(i)
    if (hasFracture) {
      fcOut[3 * v] = fCenter.getX(i)
      fcOut[3 * v + 1] = fCenter.getY(i)
      fcOut[3 * v + 2] = fCenter.getZ(i)
      faOut[3 * v] = fAxis.getX(i)
      faOut[3 * v + 1] = fAxis.getY(i)
      faOut[3 * v + 2] = fAxis.getZ(i)
      fpOut[3 * v] = fParams.getX(i)
      fpOut[3 * v + 1] = fParams.getY(i)
      fpOut[3 * v + 2] = fParams.getZ(i)
    }
    ids[v] = id
    sides[v] = layer
    masses[v] = mass[id]
    faults[2 * v] = mainEdges[welded[i]]
    faults[2 * v + 1] = minorEdges[welded[i]]
    return v
  }
  for (let i = 0; i < index.length; i++) faces[i] = vertex(index[i], regions[Math.floor(i / 3)], 0)
  let face = index.length
  for (const i of pairs) {
    const id = regions[Math.floor(i / 3)], a = index[i], b = index[i % 3 === 2 ? i - 2 : i + 1]
    const topA = vertex(a, id, 1), topB = vertex(b, id, 1)
    const backA = vertex(a, id, 2), backB = vertex(b, id, 2)
    faces[face++] = topA
    faces[face++] = backA
    faces[face++] = topB
    faces[face++] = backA
    faces[face++] = backB
    faces[face++] = topB
  }
  const crustIndices = face
  // The release geometry has a matching reverse-wound underside. It
  // remains closed seen from behind, even as individual pieces tumble.
  if (compact) for (let i = 0; i < index.length; i += 3) {
    const id = regions[i / 3]
    faces[face++] = vertex(index[i + 2], id, 2)
    faces[face++] = vertex(index[i + 1], id, 2)
    faces[face++] = vertex(index[i], id, 2)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(points.slice(0, cursor * 3), 3))
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals.slice(0, cursor * 3), 3))
  geometry.setAttribute('uv', new THREE.BufferAttribute(texcoords.slice(0, cursor * 2), 2))
  if (hasFracture) {
    geometry.setAttribute('fractureCenter', new THREE.BufferAttribute(fcOut.slice(0, cursor * 3), 3))
    geometry.setAttribute('fractureAxis', new THREE.BufferAttribute(faOut.slice(0, cursor * 3), 3))
    geometry.setAttribute('fractureParams', new THREE.BufferAttribute(fpOut.slice(0, cursor * 3), 3))
  }
  geometry.setAttribute('plateId', new THREE.BufferAttribute(ids.slice(0, cursor * 1), 1))
  geometry.setAttribute('layer', new THREE.BufferAttribute(sides.slice(0, cursor * 1), 1))
  geometry.setAttribute('mass', new THREE.BufferAttribute(masses.slice(0, cursor * 1), 1, true))
  geometry.setAttribute('fault', new THREE.BufferAttribute(faults.slice(0, cursor * 2), 2, true))
  geometry.setIndex(new THREE.BufferAttribute(cursor < 65536 ? new Uint16Array(faces) : faces, 1))
  geometry.setDrawRange(0, compact ? face : crustIndices)
  geometry.userData.crustIndices = crustIndices
  geometry.userData.fullIndices = face
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), source.boundingSphere.radius * 1.35)
  return { geometry, centers }
}

// Stagger bursts around the silhouette, leaving the centre of C3 clear.
// Each direction also drives its antipode so the reverse side stays alive.
const sites = Array.from({ length: 21 }, (_, i) => {
  const angle = .35 + i * TAU * 8 / 21
  const z = .44 + .18 * Math.sin(i * 2.17)
  const r = Math.sqrt(1 - z * z)
  return new THREE.Vector3(r * Math.cos(angle), r * Math.sin(angle), z)
})
const interval = 2.8

export function plateTarget(center, id, time, hit,
  amplitude = .86 + .14 * Math.sin(id * 17.7), lag = .22 * (1 + Math.sin(id * 47))) {
  const latest = Math.floor(time / interval)
  let idle = 0
  for (let i = latest - 3; i <= latest; i++) {
    const site = sites[(i + sites.length) % sites.length]
    const alignment = Math.abs(center.dot(site))
    if (alignment <= .907) continue
    const weight = smoothstep(alignment, .907, .992)
    const delay = .8 * (1 - weight) + lag
    const age = time - i * interval - delay
    const pulse = smoothstep(age, 0, 3.9) * (1 - smoothstep(age, 4.3, 8.6))
    idle = Math.max(idle, weight * pulse)
  }
  const hover = hit ? 1 - smoothstep(center.distanceToSquared(hit), .012, .235) : 0
  return Math.max(idle * .96, hover) * amplitude
}

export function createLift(centers, canvas) {
  const data = new Float32Array(centers.length * 4)
  const inertia = new Float32Array(centers.length)
  const rates = centers.map((_, i) => .65 * Math.sin(i * 7))
  const amplitudes = centers.map((_, i) => .86 + .14 * Math.sin(i * 17.7))
  const delays = centers.map((_, i) => .22 * (1 + Math.sin(i * 47)))
  centers.forEach((center, i) => {
    center.toArray(data, i * 4)
    inertia[i] = data[i * 4 + 3] = plateTarget(center, i, 0, null)
  })
  const texture = new THREE.DataTexture(data, centers.length, 1, THREE.RGBAFormat, THREE.FloatType)
  texture.needsUpdate = true
  const pointer = new THREE.Vector2(), raycaster = new THREE.Raycaster()
  const sphere = new THREE.Sphere(new THREE.Vector3(), 1), local = new THREE.Vector3()
  const inverse = new THREE.Matrix4()
  const touchPoint = new THREE.Vector4(0, 0, 1, 0)
  const lastHit = new THREE.Vector3()
  let tracking = false, energy = 0
  let active = false, time = 0, tapUntil = 0, touch = null
  const events = new AbortController()
  const options = { passive: true, signal: events.signal }
  function point(event) {
    const rect = canvas.getBoundingClientRect()
    pointer.set(2 * (event.clientX - rect.left) / rect.width - 1, 1 - 2 * (event.clientY - rect.top) / rect.height)
  }
  canvas.addEventListener('pointerdown', event => {
    active = false
    tapUntil = 0
    touch = event.isPrimary && event.pointerType === 'touch' ? event : null
  }, options)
  canvas.addEventListener('pointerup', event => {
    if (event.pointerId === touch?.pointerId) {
      point(event)
      tapUntil = time + 1
      touch = null
    } else if (event.pointerType !== 'touch' && !event.buttons) {
      active = true
      point(event)
    }
  }, options)
  canvas.addEventListener('pointermove', event => {
    if (touch && Math.hypot(event.clientX - touch.clientX, event.clientY - touch.clientY) >= 8) touch = null
    active = event.pointerType !== 'touch' && !event.buttons
    if (active) point(event)
  }, options)
  for (const name of ['pointerleave', 'pointercancel']) {
    canvas.addEventListener(name, () => { active = false; touch = null }, options)
  }
  return {
    texture, touchPoint,
    update(dt, camera, shell) {
      let hit = null
      if ((active || time < tapUntil) && camera) {
        camera.updateWorldMatrix(true, false)
        shell.updateWorldMatrix(true, false)
        raycaster.setFromCamera(pointer, camera)
        raycaster.ray.applyMatrix4(inverse.copy(shell.matrixWorld).invert())
        hit = raycaster.ray.intersectSphere(sphere, local)
      }
      const speed = hit && tracking ? lastHit.distanceTo(hit) / Math.max(.001, dt) : 0
      if (!!hit !== tracking) canvas.classList?.toggle('over-crust', !!hit)
      tracking = !!hit
      if (hit) lastHit.copy(hit)
      const impulse = smoothstep(speed, .22, 2.45)
      energy = lerp(energy, impulse, 1 - Math.exp(-dt * (impulse > energy ? 16 : 3.8)))
      const response = 1 - Math.exp(-dt * (hit ? 13 - 4 * energy : 5))
      if (hit) {
        // Keep the response on the sphere, including rapid limb-to-limb moves.
        if (hit.dot(touchPoint) < -.4) touchPoint.w = 0
        const follow = touchPoint.w < .01 ? 1 : response
        touchPoint.x = lerp(touchPoint.x, hit.x, follow)
        touchPoint.y = lerp(touchPoint.y, hit.y, follow)
        touchPoint.z = lerp(touchPoint.z, hit.z, follow)
        const length = Math.hypot(touchPoint.x, touchPoint.y, touchPoint.z)
        touchPoint.x /= length
        touchPoint.y /= length
        touchPoint.z /= length
      }
      touchPoint.w = lerp(touchPoint.w, hit ? (time < tapUntil ? 1 : .75 + .25 * energy) : 0, response)
      time += dt
      for (let i = 0; i < centers.length; i++) {
        const center = centers[i]
        const target = plateTarget(center, i, time, hit, amplitudes[i], delays[i])
        const slot = i * 4 + 3
        const ease = 1 - Math.exp(-dt * ((target > data[slot] ? 5.7 : 3.6) + rates[i]))
        inertia[i] = lerp(inertia[i], target, ease)
        data[slot] = lerp(data[slot], inertia[i], ease)
      }
      texture.needsUpdate = true
    },
    dispose() { events.abort(); canvas.classList?.remove('over-crust'); texture.dispose() },
  }
}
