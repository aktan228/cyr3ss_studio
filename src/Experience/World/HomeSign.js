import * as THREE from 'three'

// Trace the two glyphs in the reference artwork around the circle's center.
function traceGlyph(commands) {
  const shape = new THREE.Shape()
  for (const [method, ...pixels] of commands) {
    shape[method](...pixels.map((pixel, axis) => axis % 2 ? (371 - pixel) / 400 : (pixel - 375) / 400))
  }
  shape.closePath()
  return shape
}

const glyphs = [
  [
    ['moveTo', 468, 190], ['lineTo', 328, 190], ['bezierCurveTo', 240, 190, 167, 268, 167, 362],
    ['bezierCurveTo', 167, 447, 226, 517, 302, 531], ['lineTo', 338, 490], ['lineTo', 329, 490],
    ['bezierCurveTo', 261, 490, 208, 430, 208, 361], ['bezierCurveTo', 208, 292, 261, 234, 328, 234],
    ['lineTo', 430, 234],
  ],
  [
    ['moveTo', 369, 292], ['lineTo', 493, 292], ['bezierCurveTo', 531, 292, 561, 323, 561, 362],
    ['bezierCurveTo', 561, 383, 553, 399, 540, 412], ['bezierCurveTo', 553, 425, 561, 443, 561, 463],
    ['bezierCurveTo', 561, 501, 531, 532, 493, 532], ['lineTo', 355, 532], ['lineTo', 392, 490],
    ['lineTo', 493, 490], ['bezierCurveTo', 509, 490, 521, 477, 521, 462],
    ['bezierCurveTo', 521, 446, 509, 434, 493, 434], ['lineTo', 414, 434], ['lineTo', 393, 414],
    ['lineTo', 414, 391], ['lineTo', 493, 391], ['bezierCurveTo', 509, 391, 521, 378, 521, 363],
    ['bezierCurveTo', 521, 347, 509, 335, 493, 335], ['lineTo', 331, 335],
  ],
]

export function logoContours() {
  return glyphs.map(glyph => traceGlyph(glyph).getPoints(16))
}

export function createFloatingGlyph(index) {
  const geometry = new THREE.ExtrudeGeometry(traceGlyph(glyphs[index]), {
    depth: 0.10, bevelEnabled: true, bevelSegments: 3, bevelSize: 0.013, bevelThickness: 0.017,
    steps: 1, curveSegments: 24,
  })
  const metal = (color, emissiveIntensity, roughness) => new THREE.MeshStandardMaterial({
    color, metalness: 0.45, roughness, emissive: color, emissiveIntensity, transparent: true,
  })
  const colors = [[0xd8e5ee, 0x566476], [0x45abf1, 0x153b61]]
  const [face, sides] = colors[index]
  geometry.computeBoundingBox()
  const restPosition = geometry.boundingBox.getCenter(new THREE.Vector3())
  geometry.translate(-restPosition.x, -restPosition.y, -restPosition.z)
  const mesh = new THREE.Mesh(geometry, [
    metal(face, index ? .50 : .30, .42),
    metal(sides, .08, .52),
  ])
  mesh.position.copy(restPosition)
  return { mesh, restPosition }
}
