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

export function createFloatingGlyph(index) {
  const geometry = new THREE.ExtrudeGeometry(traceGlyph(glyphs[index]), {
    depth: 0.10, bevelEnabled: true, bevelSegments: 5, bevelSize: 0.015, bevelThickness: 0.018,
    steps: 1, curveSegments: 40,
  })
  const metal = (color, emissiveIntensity, roughness) => new THREE.MeshStandardMaterial({
    color, metalness: 0.45, roughness, emissive: color, emissiveIntensity, transparent: true,
  })
  const colors = [[0xf4f8ff, 0x7d8fa6], [0x084afa, 0x102da5]]
  const [face, sides] = colors[index]
  geometry.computeBoundingBox()
  const restPosition = geometry.boundingBox.getCenter(new THREE.Vector3())
  geometry.translate(-restPosition.x, -restPosition.y, -restPosition.z)
  const mesh = new THREE.Mesh(geometry, [
    metal(face, index ? 0.74 : 0.48, 0.36),
    metal(sides, 0.2, 0.48),
  ])
  mesh.position.copy(restPosition)
  return { mesh, restPosition }
}

export function createHomeSign(homeQuaternion, radius) {
  const group = new THREE.Group()
  group.name = 'C3 floating metal sign'
  group.position.set(0, 0, radius + 0.26).applyQuaternion(homeQuaternion)
  group.quaternion.copy(homeQuaternion)
  group.scale.setScalar(radius * 0.83)
  group.visible = false

  const geometries = []
  const materials = []
  const letters = []
  glyphs.forEach((_, index) => {
    const letter = createFloatingGlyph(index)
    const { mesh } = letter
    geometries.push(mesh.geometry)
    materials.push(...mesh.material)
    letters.push(letter)
    group.add(mesh)
  })
  const originalEmission = materials.map(material => material.emissiveIntensity)

  return {
    group,
    setOpacity(opacity) {
      group.visible = opacity > 0
      materials.forEach(material => { material.opacity = opacity })
    },
    setDeparture(progress, viewHeight) {
      const smooth = THREE.MathUtils.smoothstep
      const departure = THREE.MathUtils.smootherstep(progress, 0.39, 0.72)
      const loosen = smooth(progress, 0.09, 0.35)
      const fade = 1 - smooth(progress, 0.67, 0.76)
      const power = 1 - smooth(progress, 0.035, 0.27)
      const travel = Math.max(8, viewHeight * 2.35) * departure / group.scale.x
      for (const [i, { mesh, restPosition }] of letters.entries()) {
        const side = i === 0 ? -1 : 1
        mesh.position.set(restPosition.x + travel * (i === 0 ? -0.52 : 0.94),
          restPosition.y + travel * (i === 0 ? 0.94 : 0.58),
          restPosition.z - travel * (i === 0 ? 0.11 : 0.19))
        mesh.rotation.set(0.11 * loosen + departure * (i === 0 ? 0.56 : -0.58),
          side * (0.08 * loosen + departure * 0.68),
          -side * (0.11 * loosen + departure * 0.51), 'YXZ')
      }
      group.visible = fade > 0
      materials.forEach((material, index) => {
        material.opacity = fade
        material.emissiveIntensity = originalEmission[index] * power
      })
    },
    dispose() {
      group.removeFromParent()
      geometries.forEach(geometry => geometry.dispose())
      materials.forEach(material => material.dispose())
    },
  }
}
