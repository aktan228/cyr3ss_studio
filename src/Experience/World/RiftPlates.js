import * as THREE from 'three'

const { smoothstep, lerp } = THREE.MathUtils
const TAU = Math.PI * 2

// Split the original triangles, keeping the baked UV islands and normals.
export function buildPlates(source, frame) {
  const centers = []
  for (let band = 0; band < 18; band++) {
    const latitude = ((band + .5) / 18 - .5) * Math.PI
    const count = Math.max(5, Math.round(21 * Math.cos(latitude)))
    for (let i = 0; i < count; i++) {
      const lon = TAU * (i + .38 * (band % 2) + .12 * Math.sin(i * 23 + band)) / count
      const lat = latitude + Math.cos(latitude) * .065 * Math.sin(lon * 3 - latitude * 2)
      centers.push(new THREE.Vector3(Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon)))
    }
  }
  const points = [], normals = [], texcoords = [], ids = [], sides = [], faces = []
  const { position, normal, uv } = source.attributes
  const index = source.index
  const home = frame.clone().invert()
  const dir = new THREE.Vector3(), tmp = new THREE.Vector3()
  const edges = new Map()
  // UV seams have duplicate vertices with the same physical coordinates.
  const keys = Array.from({length: position.count}, (_, i) => tmp.fromBufferAttribute(position,i).toArray().join(','))
  function vertex(i, id, layer) {
    points.push(position.getX(i),position.getY(i),position.getZ(i))
    normals.push(normal.getX(i),normal.getY(i),normal.getZ(i))
    texcoords.push(uv.getX(i),uv.getY(i))
    ids.push(id)
    sides.push(layer)
    return ids.length - 1
  }
  for (let i = 0; i < index.count; i += 3) {
    const tri = [index.getX(i),index.getX(i+1),index.getX(i+2)]
    dir.set(0,0,0)
    for (const j of tri) dir.add(tmp.fromBufferAttribute(position,j))
    dir.normalize().applyQuaternion(home)
    let id = 0, best = -Infinity
    for (let k = 0; k < centers.length; k++) {
      const score = centers[k].dot(dir)
      if (score > best) { id = k; best = score }
    }
    for (let k = 0; k < 3; k++) {
      const a = tri[k], b = tri[(k+1)%3]
      faces.push(vertex(a,id,0))
      const key = id + ':' + [keys[a],keys[b]].sort().join('|')
      if (!edges.delete(key)) edges.set(key, [a,b,id])
    }
  }
  for (const [a,b,id] of edges.values()) {
    const top = vertex(a,id,1)
    vertex(a,id,2)
    vertex(b,id,1)
    vertex(b,id,2)
    faces.push(top,top+1,top+2,top+1,top+3,top+2)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(texcoords, 2))
  geometry.setAttribute('plateId', new THREE.Uint16BufferAttribute(ids, 1))
  geometry.setAttribute('layer', new THREE.Uint8BufferAttribute(sides, 1))
  geometry.setIndex(faces)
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

export function plateTarget(center, id, time, hit) {
  const latest = Math.floor(time / interval)
  let idle = 0
  for (let i = latest - 3; i <= latest; i++) {
    const site = sites[(i + sites.length) % sites.length]
    const alignment = Math.abs(center.dot(site))
    if (alignment <= .907) continue
    const weight = smoothstep(alignment, .907, .992)
    const delay = .8 * (1 - weight) + .22 * (1 + Math.sin(id * 47))
    const age = time - i * interval - delay
    const pulse = smoothstep(age, 0, 3.9) * (1 - smoothstep(age, 4.3, 8.6))
    idle = Math.max(idle, weight * pulse)
  }
  const hover = hit ? 1 - smoothstep(center.distanceToSquared(hit), .012, .235) : 0
  return Math.max(idle * .96, hover) * (.86 + .14 * Math.sin(id * 17.7))
}

export function createLift(centers, canvas) {
  const data = new Float32Array(centers.length * 4)
  const inertia = new Float32Array(centers.length)
  centers.forEach((center, i) => {
    center.toArray(data, i * 4)
    inertia[i] = data[i * 4 + 3] = plateTarget(center, i, 0, null)
  })
  const texture = new THREE.DataTexture(data, centers.length, 1, THREE.RGBAFormat, THREE.FloatType)
  texture.needsUpdate = true
  const pointer = new THREE.Vector2(), raycaster = new THREE.Raycaster()
  const sphere = new THREE.Sphere(new THREE.Vector3(), 1), local = new THREE.Vector3()
  const inverse = new THREE.Matrix4()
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
    texture,
    update(dt, camera, shell) {
      let hit = null
      if ((active || time < tapUntil) && camera) {
        camera.updateWorldMatrix(true, false)
        shell.updateWorldMatrix(true, false)
        raycaster.setFromCamera(pointer, camera)
        raycaster.ray.applyMatrix4(inverse.copy(shell.matrixWorld).invert())
        hit = raycaster.ray.intersectSphere(sphere, local)
      }
      time += dt
      centers.forEach((center, i) => {
        const target = plateTarget(center, i, time, hit)
        const slot = i * 4 + 3
        const rate = (target > data[slot] ? 5.7 : 3.6) + .65 * Math.sin(i * 7)
        const ease = 1 - Math.exp(-dt * rate)
        inertia[i] = lerp(inertia[i], target, ease)
        data[slot] = lerp(data[slot], inertia[i], ease)
      })
      texture.needsUpdate = true
    },
    dispose() { events.abort(); texture.dispose() },
  }
}
