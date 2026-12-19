import * as THREE from 'three'

// Rasterise into the local frame of the arriving rock. Project each vertex
// once, retaining the frontmost cut or exterior face at every sample.
function findSeat(mark, surfaces, id, frame) {
  const inverse = frame.clone().invert()
  const bounds = new THREE.Box3(), point = new THREE.Vector3()
  const projected = surfaces.map(({ geometry, crust }) => {
    const position = geometry.attributes.position, ids = geometry.attributes.fractureParams
    const coordinates = new Float32Array(position.count * 3)
    for (let i = 0; i < position.count; i++) {
      if (Math.round(ids.getZ(i)) !== id) continue
      point.fromBufferAttribute(position, i).applyMatrix4(inverse)
      bounds.expandByPoint(point)
      point.toArray(coordinates, i * 3)
    }
    return { coordinates, ids, crust, index: geometry.index?.array }
  })
  if (bounds.isEmpty()) return null
  const resolution = 112
  const size = bounds.getSize(new THREE.Vector3())
  const step = Math.max(size.x, size.y) / (resolution - 3)
  const field = new Float32Array(resolution * resolution).fill(-Infinity)
  const crust = new Uint8Array(field.length)
  const gridX = x => (x - bounds.min.x) / step + 1
  const gridY = y => (y - bounds.min.y) / step + 1
  for (const { index, ids, coordinates, crust: exterior } of projected) {
    for (let i = 0; i < (index?.length ?? ids.count); i += 3) {
      if (Math.round(ids.getZ(index ? index[i] : i)) !== id) continue
      const a = 3 * (index ? index[i] : i), b = 3 * (index ? index[i + 1] : i + 1), c = 3 * (index ? index[i + 2] : i + 2)
      const ax = gridX(coordinates[a]), bx = gridX(coordinates[b]), cx = gridX(coordinates[c])
      const ay = gridY(coordinates[a + 1]), by = gridY(coordinates[b + 1]), cy = gridY(coordinates[c + 1])
      const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay)
      if (area <= 1e-7) continue
      for (let y = Math.ceil(Math.min(ay, by, cy)); y <= Math.floor(Math.max(ay, by, cy)); y++) {
        for (let x = Math.ceil(Math.min(ax, bx, cx)); x <= Math.floor(Math.max(ax, bx, cx)); x++) {
          const u = ((x - ax) * (cy - ay) - (y - ay) * (cx - ax)) / area
          const v = ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / area
          if (u < -1e-5 || v < -1e-5 || u + v > 1.00001) continue
          const depth = coordinates[a + 2] * (1 - u - v) + coordinates[b + 2] * u + coordinates[c + 2] * v
          const k = y * resolution + x
          if (depth > field[k]) {
            field[k] = depth
            crust[k] = Number(exterior)
          }
        }
      }
    }
  }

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
  if (!center) return null
  return { bounds, step, scale, center, field, resolution }
}

// An orthographic projection in the original model's coordinate system
// renders the glyph on the rock itself and stays registered during spin.
export function shardInlayFrame(contour, surfaces, id, frame) {
  const box = new THREE.Box2().setFromPoints(contour)
  const midpoint = box.getCenter(new THREE.Vector2())
  box.min.sub(midpoint)
  box.max.sub(midpoint)
  const seat = findSeat(box, surfaces, id, frame)
  if (!seat) return null
  const { bounds, step, scale, center, field, resolution } = seat
  const x = bounds.min.x + (center.x - 1) * step
  const y = bounds.min.y + (center.y - 1) * step
  const z = field[center.y * resolution + center.x]
  const modelToGlyph = new THREE.Matrix4().makeTranslation(midpoint.x, midpoint.y, 1)
    .multiply(new THREE.Matrix4().makeScale(1 / scale, 1 / scale, 1 / scale))
    .multiply(new THREE.Matrix4().makeTranslation(-x, -y, -z)).multiply(frame.clone().invert())
  return { modelToGlyph, scale }
}

// Rigid signs can still use the same fit to position a bevel above a surface.
export function seatShardSign(glyph, surfaces, id, frame) {
  glyph.scale(1, 1, 1.45).rotateY(THREE.MathUtils.degToRad(-34))
  glyph.computeBoundingBox()
  const seat = findSeat(glyph.boundingBox, surfaces, id, frame)
  if (!seat) return false
  const { bounds, step, scale, center, field, resolution } = seat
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
