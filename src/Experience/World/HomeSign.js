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

// The first 12% of this loop matches the header wordmark's glitch timing.
const jolt = [[0, 0, 0], [.02, -2, 1], [.04, 0, 0], [.06, 3, -1], [.08, 0, 0], [.10, -2, 1], [.12, 0, 0]]
const redCuts = [
  [0, -4, 0, .8, .15, .48], [.03, 5, 1, .65, .58, .12], [.06, 0, 0, 0, .58, .12],
  [.08, -4, 0, .8, .15, .48], [.10, 5, 1, .65, .58, .12], [.12, 0, 0, 0, .58, .12],
]
const blueCuts = [
  [0, 4, 1, .9, .48, .15], [.03, -5, 0, .7, .12, .58], [.06, 0, 0, 0, .12, .58],
  [.08, 4, 1, .9, .48, .15], [.10, -5, 0, .7, .12, .58], [.12, 0, 0, 0, .12, .58],
]

function glitchFrame(keys, phase, layer) {
  const next = keys.findIndex(([stop]) => stop > phase)
  const from = keys[next - 1], to = keys[next]
  const weight = (phase - from[0]) / (to[0] - from[0])
  const at = axis => THREE.MathUtils.lerp(from[axis], to[axis], weight)
  layer.shift.value.set(at(1), -at(2)).multiplyScalar(0.0045)
  if (from.length > 3) {
    layer.alpha.value = at(3)
    layer.cut.value.set(-0.405 + at(5) * 0.86, 0.455 - at(4) * 0.86)
  }
}

export function createHomeHologram(homeQuaternion, radius, canvas) {
  const group = new THREE.Group()
  group.name = 'C3 hologram'
  group.position.set(0, 0, radius * 1.07).applyQuaternion(homeQuaternion)
  group.quaternion.copy(homeQuaternion)
  group.scale.setScalar(radius * 1.12)
  group.visible = false

  const opacity = { value: 0 }
  const time = { value: 0 }
  const base = { shift: { value: new THREE.Vector2() }, alpha: { value: 1 }, cut: { value: new THREE.Vector2(-1, 1) } }
  const echoes = [redCuts, blueCuts].map((keys, i) => ({
    keys, meshes: [], shift: { value: new THREE.Vector2() }, alpha: { value: 0 },
    cut: { value: new THREE.Vector2() }, tint: { value: new THREE.Color(i ? 0x12aaff : 0xff2357) },
  }))
  const letters = glyphs.map((glyph, index) => {
    const geometry = new THREE.ShapeGeometry(traceGlyph(glyph), 40)
    const material = new THREE.ShaderMaterial({
      uniforms: { opacity, time, shift: base.shift, alpha: base.alpha, cut: base.cut,
        tint: { value: new THREE.Color(index ? 0x149bff : 0xa4e7ff) } },
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      vertexShader: `
        uniform vec2 shift;
        varying vec2 vSignPoint;
        void main() {
          vSignPoint = position.xy;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position.xy + shift, position.z, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 tint;
        uniform float time, opacity, alpha;
        uniform vec2 cut;
        varying vec2 vSignPoint;
        void main() {
          float rows = vSignPoint.y * 42.0;
          float rowDistance = abs(fract(rows) - 0.5);
          float antialias = min(0.12, max(0.007, fwidth(rows) * 0.4));
          float stripe = 1.0 - smoothstep(0.37 - antialias, 0.37 + antialias, rowDistance);
          float height = fract(time * 0.34) * 1.62 - 0.81;
          float sweep = exp(-abs(vSignPoint.y - height) * 31.0);
          float lineCore = 1.0 - smoothstep(0.0, 0.37, rowDistance);
          float slice = step(cut.x, vSignPoint.y) * step(vSignPoint.y, cut.y);
          gl_FragColor = vec4(tint * (1.16 + 0.30 * lineCore + 0.58 * sweep),
            opacity * alpha * slice * stripe * (0.80 + 0.18 * sweep));
          #include <colorspace_fragment>
        }
      `,
    })
    const mesh = new THREE.Mesh(geometry, material)
    group.add(mesh)
    echoes.forEach((layer, i) => {
      const overlay = material.clone()
      overlay.uniforms = { opacity, time, shift: layer.shift, alpha: layer.alpha, cut: layer.cut, tint: layer.tint }
      const echo = new THREE.Mesh(geometry, overlay)
      echo.renderOrder = i + 1
      echo.visible = false
      layer.meshes.push(echo)
      group.add(echo)
    })
    return mesh
  })

  const pointer = new THREE.Vector2()
  const raycaster = new THREE.Raycaster()
  const sphere = new THREE.Sphere()
  const nearRock = new THREE.Vector3()
  let onCanvas = false
  let hoverTime = 0
  function movePointer(event) {
    const rect = canvas.getBoundingClientRect()
    onCanvas = event.pointerType !== 'touch' && rect.width > 0 && rect.height > 0
    if (onCanvas) pointer.set(2 * (event.clientX - rect.left) / rect.width - 1,
      1 - 2 * (event.clientY - rect.top) / rect.height)
  }
  function leaveCanvas() { onCanvas = false }
  canvas.addEventListener('pointermove', movePointer, { passive: true })
  canvas.addEventListener('pointerleave', leaveCanvas)
  function canHover(camera, body) {
    if (!onCanvas || !group.visible || !camera) return false
    camera.updateWorldMatrix(true, false)
    raycaster.setFromCamera(pointer, camera)
    group.updateWorldMatrix(true, true)
    const [hit] = raycaster.intersectObjects(letters, false)
    if (!hit) return false
    body.updateWorldMatrix(true, false)
    sphere.copy(body.geometry.boundingSphere).applyMatrix4(body.matrixWorld)
    const rock = raycaster.ray.intersectSphere(sphere, nearRock)
    return !rock || rock.distanceTo(raycaster.ray.origin) > hit.distance
  }

  return {
    group,
    setState(reveal, fracture) {
      opacity.value = reveal * (1 - THREE.MathUtils.smoothstep(fracture, 0.04, 0.36))
      group.visible = opacity.value > 0
    },
    update(dt, camera, body) {
      if (group.visible) time.value += dt
      const hovered = canHover(camera, body)
      const phase = (hoverTime % 2) / 2
      const glitch = hovered && phase < .12
      if (glitch) glitchFrame(jolt, phase, base)
      else base.shift.value.set(0, 0)
      for (const layer of echoes) {
        if (glitch) glitchFrame(layer.keys, phase, layer)
        for (const mesh of layer.meshes) mesh.visible = glitch
      }
      hoverTime = hovered ? hoverTime + dt : 0
    },
    dispose() {
      canvas.removeEventListener('pointermove', movePointer)
      canvas.removeEventListener('pointerleave', leaveCanvas)
      group.removeFromParent()
      for (const layer of echoes) for (const mesh of layer.meshes) mesh.material.dispose()
      for (const { geometry, material } of letters) {
        geometry.dispose()
        material.dispose()
      }
    },
  }
}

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
