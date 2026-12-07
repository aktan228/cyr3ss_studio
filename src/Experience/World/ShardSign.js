import * as THREE from 'three'

// Rasterize the shard from its arrival direction in mesh space. The frontmost
// depth includes cut faces so only visible exterior crust can carry the sign.
export function seatShardSign(glyph, surfaces, id, frame) {
  const inverse = frame.clone().invert()
  const triangles = []
  const bounds = new THREE.Box3()
  for (const surface of surfaces) {
    const positions = surface.geometry.attributes.position
    const ids = surface.geometry.attributes.fractureParams
    const indices = surface.geometry.index
    for (let i = 0; i < (indices?.count ?? positions.count); i += 3) {
      const first = indices ? indices.getX(i) : i
      if (Math.round(ids.getZ(first)) !== id) continue
      const triangle = [first, indices ? indices.getX(i + 1) : i + 1, indices ? indices.getX(i + 2) : i + 2]
        .map(index => new THREE.Vector3().fromBufferAttribute(positions, index).applyMatrix4(inverse))
      triangle.forEach(point => bounds.expandByPoint(point))
      triangles.push({ vertices: triangle, crust: surface.crust })
    }
  }
  if (bounds.isEmpty()) return false
  const resolution = 112
  const size = bounds.getSize(new THREE.Vector3())
  const step = Math.max(size.x, size.y) / (resolution - 3)
  const field = new Float32Array(resolution * resolution).fill(-Infinity)
  const crust = new Uint8Array(field.length)
  const gridX = x => (x - bounds.min.x) / step + 1
  const gridY = y => (y - bounds.min.y) / step + 1
  for (const { vertices: [a, b, c], crust: exterior } of triangles) {
    const ax = gridX(a.x), bx = gridX(b.x), cx = gridX(c.x)
    const ay = gridY(a.y), by = gridY(b.y), cy = gridY(c.y)
    const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay)
    if (area <= 1e-7) continue
    for (let y = Math.ceil(Math.min(ay, by, cy)); y <= Math.floor(Math.max(ay, by, cy)); y++) {
      for (let x = Math.ceil(Math.min(ax, bx, cx)); x <= Math.floor(Math.max(ax, bx, cx)); x++) {
        const u = ((x - ax) * (cy - ay) - (y - ay) * (cx - ax)) / area
        const v = ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / area
        if (u < -1e-5 || v < -1e-5 || u + v > 1.00001) continue
        const depth = a.z + u * (b.z - a.z) + v * (c.z - a.z)
        const index = y * resolution + x
        if (depth > field[index]) {
          field[index] = depth
          crust[index] = Number(exterior)
        }
      }
    }
  }

  // Keep the same rigid bevel and sidewalls as the HOME letters, with
  // a three-quarter angle so the extrusion is visible on arrival.
  glyph.scale(1, 1, 1.45).rotateY(THREE.MathUtils.degToRad(-34))
  glyph.computeBoundingBox()
  const mark = glyph.boundingBox
  const midX = gridX((bounds.min.x + bounds.max.x) / 2)
  const midY = gridY((bounds.min.y + bounds.max.y) / 2)
  let center
  let scale
  for (scale of [0.30, 0.25, 0.20, 0.16]) {
    const halfX = Math.ceil(Math.max(-mark.min.x, mark.max.x) * scale / step) + 2
    const halfY = Math.ceil(Math.max(-mark.min.y, mark.max.y) * scale / step) + 2
    let best = Infinity
    for (let y = halfY + 1; y < resolution - halfY; y += 2) {
      for (let x = halfX + 1; x < resolution - halfX; x += 2) {
        let low = Infinity, high = -Infinity
        let fitsCrust = true
        for (let dy = -halfY; dy <= halfY; dy++) {
          for (let dx = -halfX; dx <= halfX; dx++) {
            const index = (y + dy) * resolution + x + dx
            if (!crust[index]) {
              fitsCrust = false
              break
            }
            low = Math.min(low, field[index])
            high = Math.max(high, field[index])
          }
          if (!fitsCrust) break
        }
        if (!fitsCrust) continue
        const score = (high - low) * 1.4 + Math.hypot(x - midX, y - midY) * step * 0.33
        if (score < best) {
          best = score
          center = { x, y }
        }
      }
    }
    if (center) break
  }
  if (!center) return false

  const positions = glyph.attributes.position
  let lift = -Infinity
  for (let i = 0; i < positions.count; i++) {
    const x = center.x + positions.getX(i) * scale / step
    const y = center.y + positions.getY(i) * scale / step
    const row = Math.floor(y) * resolution + Math.floor(x)
    const tx = x % 1, ty = y % 1
    const depth = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(field[row], field[row + 1], tx),
      THREE.MathUtils.lerp(field[row + resolution], field[row + resolution + 1], tx),
      ty,
    )
    lift = Math.max(lift, depth - positions.getZ(i) * scale)
  }
  glyph.scale(scale, scale, scale)
  glyph.translate(bounds.min.x + (center.x - 1) * step, bounds.min.y + (center.y - 1) * step, lift + 0.008)
  glyph.applyMatrix4(frame)
  return true
}
