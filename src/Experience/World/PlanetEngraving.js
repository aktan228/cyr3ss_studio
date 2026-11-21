import * as THREE from 'three'

// The existing C3 silhouette, sampled as a signed distance field. No badge,
// overlay mesh or font is involved: this field cuts the planet's own surface.
export function logoContours() {
  const c = new THREE.Shape()
  c.moveTo(0.025, 0.34); c.lineTo(-0.10, 0.34)
  c.bezierCurveTo(-0.32, 0.34, -0.46, 0.20, -0.46, 0)
  c.bezierCurveTo(-0.46, -0.20, -0.32, -0.34, -0.10, -0.34)
  c.lineTo(-0.055, -0.34); c.lineTo(0.065, -0.21); c.lineTo(-0.10, -0.21)
  c.bezierCurveTo(-0.24, -0.21, -0.32, -0.13, -0.32, 0)
  c.bezierCurveTo(-0.32, 0.13, -0.24, 0.21, -0.10, 0.21)
  c.lineTo(-0.095, 0.21); c.closePath()
  const three = new THREE.Shape()
  three.moveTo(0.085, 0.22); three.lineTo(0.29, 0.22)
  three.bezierCurveTo(0.48, 0.22, 0.50, 0.02, 0.385, -0.045)
  three.bezierCurveTo(0.52, -0.12, 0.46, -0.34, 0.29, -0.34)
  three.lineTo(0.005, -0.34); three.lineTo(0.12, -0.215); three.lineTo(0.28, -0.215)
  three.bezierCurveTo(0.38, -0.215, 0.38, -0.10, 0.28, -0.10)
  three.lineTo(0.125, -0.10); three.lineTo(0.075, -0.045); three.lineTo(0.125, 0.005)
  three.lineTo(0.28, 0.005)
  three.bezierCurveTo(0.38, 0.005, 0.38, 0.095, 0.28, 0.095)
  three.lineTo(-0.025, 0.095); three.closePath()
  return [c, three].map(shape => shape.getPoints(16))
}

export function signedPolygonDistance(x, y, polygon) {
  let distance = Infinity, inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[j], b = polygon[i], dx = b.x - a.x, dy = b.y - a.y
    const t = THREE.MathUtils.clamp(((x - a.x) * dx + (y - a.y) * dy) / Math.max(dx * dx + dy * dy, 1e-12), 0, 1)
    distance = Math.min(distance, Math.hypot(x - a.x - t * dx, y - a.y - t * dy))
    if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside ? -distance : distance
}

const FIELD_EXTENT = 1.6, DISTANCE_RANGE = 0.16
const fissures = [
  [[-0.41, 0.16], [-0.53, 0.22], [-0.58, 0.32], [-0.73, 0.38]],
  [[-0.16, 0.32], [-0.12, 0.45], [-0.02, 0.52], [0.03, 0.68]],
  [[0.44, -0.17], [0.55, -0.21], [0.57, -0.35], [0.70, -0.48]],
  [[-0.12, -0.30], [-0.16, -0.46], [-0.10, -0.55], [-0.17, -0.69]],
]
function fissureDistance(x, y) {
  let distance = 1
  for (const line of fissures) for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1], [bx, by] = line[i]
    const dx = bx - ax, dy = by - ay
    const t = THREE.MathUtils.clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1)
    const taper = 1 - (i - 1 + t) / (line.length - 1)
    distance = Math.min(distance, Math.hypot(x - ax - t * dx, y - ay - t * dy) - (0.001 + taper * 0.0045))
  }
  return distance
}
export function createEngravingField(size = 256) {
  const contours = logoContours(), pixels = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const px = ((x + 0.5) / size - 0.5) * FIELD_EXTENT
    const py = ((y + 0.5) / size - 0.5) * FIELD_EXTENT
    const distance = Math.min(...contours.map(polygon => signedPolygonDistance(px, py, polygon)))
    const encoded = Math.round(THREE.MathUtils.clamp(0.5 + distance / DISTANCE_RANGE, 0, 1) * 255)
    const offset = (y * size + x) * 4
    pixels[offset] = pixels[offset + 2] = encoded
    pixels[offset + 1] = Math.round(THREE.MathUtils.clamp(0.5 + fissureDistance(px, py) / DISTANCE_RANGE, 0, 1) * 255)
    pixels[offset + 3] = 255
  }
  const texture = new THREE.DataTexture(pixels, size, size, THREE.RGBAFormat)
  texture.name = 'C3 carved stone distance field'
  texture.minFilter = THREE.LinearFilter; texture.magFilter = THREE.LinearFilter
  texture.generateMipmaps = false
  texture.needsUpdate = true
  return texture
}

export function createPlanetEngraving(body, homeQuaternion) {
  body.updateWorldMatrix(true, false)
  const inverse = body.matrixWorld.clone().invert()
  const outward = new THREE.Vector3(0, 0, 1).applyQuaternion(homeQuaternion).transformDirection(inverse)
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(homeQuaternion).transformDirection(inverse)
  const right = new THREE.Vector3().crossVectors(up, outward).normalize()
  up.crossVectors(outward, right).normalize()
  const radius = body.geometry.boundingSphere.radius
  const frame = new THREE.Matrix4().makeBasis(right, up, outward)
  frame.setPosition(body.geometry.boundingSphere.center)
  frame.scale(new THREE.Vector3(radius * 1.1, radius * 1.1, radius))
  const uniforms = {
    uEngravingField: { value: createEngravingField() },
    uEngravingFrame: { value: frame.invert() },
    uEngravingDepth: { value: radius * 0.032 },
    uEngravingReveal: { value: 0 },
  }
  return { uniforms, dispose() { uniforms.uEngravingField.value.dispose() } }
}

const fieldGLSL = `
  uniform sampler2D uEngravingField;
  uniform mat4 uEngravingFrame;
  uniform float uEngravingDepth;
  float engravingHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float engravingNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(engravingHash(i), engravingHash(i + vec2(1, 0)), f.x),
      mix(engravingHash(i + vec2(0, 1)), engravingHash(i + vec2(1, 1)), f.x), f.y);
  }
  vec3 engravingCoordinates(vec3 p) { return (uEngravingFrame * vec4(p, 1.0)).xyz; }
  float engravingDistance(vec3 p) {
    vec2 uv = p.xy / 1.6 + 0.5;
    float distance = (texture2D(uEngravingField, clamp(uv, 0.0, 1.0)).r - 0.5) * 0.16;
    // Break the machined outline into small mineral chips; keep the silhouette.
    distance += (engravingNoise(p.xy * 150.0) - 0.5) * 0.009;
    return max(distance, max(abs(p.x), abs(p.y)) - 0.76);
  }
  float engravingCavity(vec3 p) {
    vec2 uv = clamp(p.xy / 1.6 + 0.5, 0.0, 1.0);
    float fissure = (texture2D(uEngravingField, uv).g - 0.5) * 0.16;
    float cut = 1.0 - smoothstep(-0.018, 0.009, engravingDistance(p));
    float crack = (1.0 - smoothstep(-0.001, 0.006, fissure)) * 0.4;
    return max(cut, crack) * smoothstep(0.48, 0.70, p.z);
  }
  vec3 engravedSurface(vec3 p, vec3 n) {
    return p - normalize(n) * engravingCavity(engravingCoordinates(p)) * uEngravingDepth;
  }
`

// Compose before the cracking-shell motion hook. The distance coordinates are
// captured before motion, so the carved image stays on each moving rock.
export function applyPlanetEngraving(material, engraving) {
  const previous = material.onBeforeCompile, previousKey = material.customProgramCacheKey()
  material.defines = { ...material.defines, PLANET_ENGRAVING: 1 }
  material.onBeforeCompile = shader => {
    previous.call(material, shader)
    Object.assign(shader.uniforms, engraving.uniforms)
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${fieldGLSL}\nvarying vec3 vEngravingPosition;\nvarying float vEngravingStrength;`)
    // Capture source coordinates before any motion hook runs. Both hooks
    // replace begin_vertex, so appending here would overwrite the cracking
    // transform (and reset its strength) after it had already been computed.
    shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', `
      #include <uv_vertex>
      vEngravingPosition = engravingCoordinates(position);
      vEngravingStrength = 1.0;
    `)
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      #ifndef CRACKING_MOTION
        transformed = engravedSurface(position, normal);
      #endif
    `)
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `
      #include <common>
      ${fieldGLSL}
      varying vec3 vEngravingPosition;
      varying float vEngravingStrength;
      uniform float uEngravingReveal;
    `)
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `
      #include <normal_fragment_maps>
      float carvedHeight = -engravingCavity(vEngravingPosition) * uEngravingDepth * vEngravingStrength;
      vec3 carveDx = dFdx(-vViewPosition), carveDy = dFdy(-vViewPosition);
      vec3 carveR1 = cross(carveDy, normal), carveR2 = cross(normal, carveDx);
      float carveDet = dot(carveDx, carveR1);
      normal = normalize(max(abs(carveDet), 0.00000001) * normal - sign(carveDet) *
        (dFdx(carvedHeight) * carveR1 + dFdy(carvedHeight) * carveR2));
    `)
    shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', `
      #include <roughnessmap_fragment>
      roughnessFactor = mix(roughnessFactor, max(roughnessFactor, 0.88), carvedMask);
    `)
    shader.fragmentShader = shader.fragmentShader.replace('#include <metalnessmap_fragment>', `
      #include <metalnessmap_fragment>
      metalnessFactor *= mix(1.0, 0.15, carvedMask);
    `)
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      float carvedDistance = engravingDistance(vEngravingPosition);
      float carvedFront = smoothstep(0.48, 0.70, vEngravingPosition.z) * vEngravingStrength;
      float carvedMask = (1.0 - smoothstep(-0.004, 0.005, carvedDistance)) * carvedFront;
      float carvedLip = (1.0 - smoothstep(0.002, 0.017, abs(carvedDistance + 0.002))) * carvedFront;
      vec2 fieldUv = clamp(vEngravingPosition.xy / 1.6 + 0.5, 0.0, 1.0);
      float fissureDistance = (texture2D(uEngravingField, fieldUv).g - 0.5) * 0.16;
      float carvedFissure = (1.0 - smoothstep(-0.001, 0.006, fissureDistance)) * carvedFront * (1.0 - carvedMask);
      // The distance gradient points toward the wall facing the hidden light.
      vec2 sampleX = vec2(0.004, 0.0), sampleY = vec2(0.0, 0.004);
      vec2 wallGradient = vec2(
        texture2D(uEngravingField, fieldUv + sampleX).r - texture2D(uEngravingField, fieldUv - sampleX).r,
        texture2D(uEngravingField, fieldUv + sampleY).r - texture2D(uEngravingField, fieldUv - sampleY).r);
      float wallFacing = dot(wallGradient / max(length(wallGradient), 0.0001), vec2(-0.60, 0.80));
      float litWall = smoothstep(-0.05, 0.82, wallFacing) * carvedMask;
      float insetWall = 1.0 - smoothstep(0.002, 0.014, abs(carvedDistance + 0.016));
      float innerBounce = (1.0 - smoothstep(0.008, 0.034, abs(carvedDistance + 0.016))) * litWall;
      // Graphite mineral, with exposed stone on the lip and a dark cavity floor.
      diffuseColor.rgb *= 1.0 - max(carvedMask, carvedFissure) * 0.66;
      diffuseColor.rgb += vec3(0.055, 0.064, 0.075) * carvedLip;
    `)
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_begin>', `
      totalEmissiveRadiance *= 1.0 - carvedMask;
      float mineralGrain = 0.25 + engravingNoise(vEngravingPosition.xy * 175.0) * 0.65;
      vec3 wallGlow = vec3(0.018, 0.29, 0.90) * insetWall * litWall * mix(0.52, 0.92, mineralGrain);
      vec3 fissureGlow = vec3(0.003, 0.075, 0.28) * carvedFissure * mineralGrain;
      totalEmissiveRadiance += (wallGlow + fissureGlow) * uEngravingReveal;
      #include <lights_fragment_begin>
    `)
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      outgoingLight *= 1.0 - carvedMask * 0.34;
      outgoingLight += vec3(0.002, 0.037, 0.11) * innerBounce * uEngravingReveal;
      #include <opaque_fragment>
    `)
  }
  material.customProgramCacheKey = () => `${previousKey}-carved-c3-lit-inner-wall-v5`
  material.needsUpdate = true
}
