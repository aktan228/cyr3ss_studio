import * as THREE from 'three'

const TAU = Math.PI * 2

// Arc-length parameterisation including the four straight runs and four fillets.
// xy is a point on the profile, zw is its outward unit normal.
function roundedProfile(out, t, x, y, radius) {
  x -= radius
  y -= radius
  const arc = .5 * Math.PI * radius
  let s = (x + y + arc) * 4 * t
  for (let i = 0; i < 4; i++) {
    const run = i % 2 === 0 ? 2 * x : 2 * y
    if (s < run) {
      if (i === 0) return out.set(s - x, -y - radius, 0, -1)
      if (i === 1) return out.set(x + radius, s - y, 1, 0)
      if (i === 2) return out.set(x - s, y + radius, 0, 1)
      return out.set(-x - radius, y - s, -1, 0)
    }
    s -= run
    if (s < arc || i === 3) {
      const angle = (i - 1) * Math.PI * .5 + s / radius
      const nx = Math.cos(angle), ny = Math.sin(angle)
      return out.set((i < 2 ? x : -x) + radius * nx, (i === 0 || i === 3 ? -y : y) + radius * ny, nx, ny)
    }
    s -= arc
  }
}

// Pair nearby samples twice, with staggered cells so the response can
// cross a cell boundary. Each spring is reciprocal. An unmatched texel
// points at itself. The two UV pairs fit in one RGBA8 texel (side <= 256).
export function brushLinks(positions, side) {
  if (side > 256 || side * side * 3 !== positions.length) throw new RangeError('Invalid brush grid')
  const links = new Uint8Array(side * side * 4)
  const pending = new Int32Array(64 * 64 * 16)
  for (let pass = 0; pass < 2; pass++) {
    pending.fill(-1)
    const shift = pass * .5
    for (let i = 0; i < side * side; i++) {
      const x = Math.floor(positions[3*i] * 16 + shift) + 32
      const y = Math.floor(positions[3*i+1] * 16 + shift) + 32
      const z = Math.floor(positions[3*i+2] * 16 + shift) + 8
      const cell = x + 64 * (y + 64 * z)
      const peer = pending[cell]
      pending[cell] = peer < 0 ? i : -1
      const j = peer < 0 ? i : peer
      const a = i * 4 + pass * 2, b = j * 4 + pass * 2
      links[a] = j % side
      links[a+1] = Math.floor(j / side)
      links[b] = i % side
      links[b+1] = Math.floor(i / side)
    }
  }
  return links
}

// Surface and orbit are two poses of the same particle. A low-discrepancy
// sequence covers the bevel without clumping at the mesh triangulation.
export function sampleInstagram(count) {
  const positions = new Float32Array(count * 3)
  const normals = new Float32Array(count * 3)
  const orbits = new Float32Array(count * 3)
  const seeds = new Float32Array(count)
  let state = 1701
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
  const rim = new THREE.Vector4(), section = new THREE.Vector4()
  const p = new THREE.Vector3(), n = new THREE.Vector3()
  const frameEnd = Math.round(.712 * count), lensEnd = Math.round(.977 * count)

  for (let i = 0; i < count; i++) {
    const u = (.5 + i * .7548776662466927 + random() * .002) % 1
    const v = (.5 + i * .5698402909980532 + random() * .012) % 1
    if (i < frameEnd) {
      roundedProfile(rim, u, 1.23, 1.23, .41)
      roundedProfile(section, v, .144, .264, .052)
      p.set(rim.x + section.x * rim.z, rim.y + section.x * rim.w, section.y)
      n.set(rim.z * section.z, rim.w * section.z, section.w)
    } else if (i < lensEnd) {
      const x = Math.cos(TAU * u), y = Math.sin(TAU * u)
      const r = .65 + .121 * Math.cos(TAU * v)
      p.set(r * x, r * y, .252 * Math.sin(TAU * v))
      n.set(x * Math.cos(TAU * v), y * Math.cos(TAU * v), .48 * Math.sin(TAU * v)).normalize()
    } else {
      const z = 2 * v - 1, radial = Math.sqrt(1 - z * z)
      const x = radial * Math.cos(TAU * u), y = radial * Math.sin(TAU * u)
      p.set(.79 + .14 * x, .79 + .14 * y, .248 * z)
      n.set(x, y, .565 * z).normalize()
    }
    // Keep the brush rest coordinates and the rendered sculpture identical.
    p.z *= 1.18
    n.z /= 1.18
    n.normalize()
    p.toArray(positions, i * 3)
    n.toArray(normals, i * 3)
    seeds[i] = random()

    // Each particle chooses the nearest arm of a loose, two-armed spiral.
    // Store a relative angle to wind into the glyph without crossing the core.
    const r = .19 + 1.62 * (1 - Math.pow(random(), .74))
    const diffuse = random() < .19
    const scatter = random() + random() + random() - 1.5
    const arm = 2.83 * Math.log(r + .1) + .14 * Math.sin(8 * r) + scatter * (diffuse ? 2.3 : .36)
    const delta = arm - Math.atan2(p.y, p.x)
    orbits[i * 3] = r
    orbits[i * 3 + 1] = delta - Math.PI * Math.round(delta / Math.PI)
    orbits[i * 3 + 2] = (random() + random() - 1) * (diffuse ? 1.26 : .68 - .25 * r) + .14 * Math.sin(arm * 2)
  }
  return { positions, normals, seeds, orbits }
}
