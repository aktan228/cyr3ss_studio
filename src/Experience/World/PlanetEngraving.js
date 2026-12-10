import * as THREE from 'three'
import { logoContours } from './HomeSign.js'

const FIELD_EXTENT = 1.28
const DISTANCE_RANGE = 0.14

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

// A few short deposits cross the floor and one wall. Long stretches of
// each letter remain unlit, including the openings between strokes.
const veins = [
  [[-0.49, 0.11], [-0.477, 0.08], [-0.434, 0.058], [-0.411, 0.064]],
  [[-0.36, -0.29], [-0.332, -0.279], [-0.296, -0.30], [-0.266, -0.338]],
  [[-0.20, 0.348], [-0.165, 0.362], [-0.141, 0.351]],
  [[0.401, -0.069], [0.429, -0.047], [0.466, -0.054]],
  [[0.224, -0.37], [0.251, -0.355], [0.279, -0.375], [0.308, -0.368]],
]

function fractureVein(x, y) {
  let strength = 0
  for (const line of veins) for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1], [bx, by] = line[i]
    const dx = bx - ax, dy = by - ay
    const t = THREE.MathUtils.clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1)
    const along = (i - 1 + t) / (line.length - 1)
    const width = 0.0038 * Math.sin(Math.PI * along)
    const distance = Math.hypot(x - ax - t * dx, y - ay - t * dy)
    strength = Math.max(strength, 1 - THREE.MathUtils.smoothstep(distance, width * 0.3, width + 0.003))
  }
  return strength
}

function noise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y)
  const hash = (a, b) => {
    const value = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
    return value - Math.floor(value)
  }
  const u = THREE.MathUtils.smoothstep(x - ix, 0, 1), v = THREE.MathUtils.smoothstep(y - iy, 0, 1)
  const mix = THREE.MathUtils.lerp
  return mix(mix(hash(ix, iy), hash(ix + 1, iy), u), mix(hash(ix, iy + 1), hash(ix + 1, iy + 1), u), v)
}

function createEngravingField() {
  const size = 256
  const [c, three] = logoContours(), pixels = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const px = ((x + 0.5) / size - 0.5) * FIELD_EXTENT
    const py = ((y + 0.5) / size - 0.5) * FIELD_EXTENT
    const distance = Math.min(signedPolygonDistance(px, py, c), signedPolygonDistance(px, py, three))
    const grain = noise(px * 115, py * 115)
    const chip = Math.max(0, noise(px * 48, py * 63) - 0.52) * 0.058
    const chippedDistance = distance - chip + (grain - 0.5) * 0.006
    const offset = (y * size + x) * 4
    pixels[offset] = Math.round(THREE.MathUtils.clamp(0.5 + chippedDistance / DISTANCE_RANGE, 0, 1) * 255)
    pixels[offset + 1] = Math.round(fractureVein(px, py) * 255)
    pixels[offset + 2] = Math.round((grain * 0.38 + noise(px * 31, py * 34) * 0.62) * 255)
    pixels[offset + 3] = 255
  }
  const texture = new THREE.DataTexture(pixels, size, size, THREE.RGBAFormat)
  texture.name = 'C3 stone relief'
  texture.minFilter = THREE.LinearFilter
  texture.magFilter = THREE.LinearFilter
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
  const { radius, center } = body.geometry.boundingSphere
  const frame = new THREE.Matrix4().makeBasis(right, up, outward)
  frame.setPosition(center)
  frame.scale(new THREE.Vector3(radius, radius, radius))
  const uniforms = {
    uEngravingField: { value: createEngravingField() },
    uEngravingFrame: { value: frame.invert() },
    uEngravingDepth: { value: radius * body.matrixWorld.getMaxScaleOnAxis() * 0.068 },
    uEngravingReveal: { value: 0 },
  }
  return { uniforms, dispose() { uniforms.uEngravingField.value.dispose() } }
}

const reliefField = `
  uniform sampler2D uEngravingField;
  uniform float uEngravingDepth, uEngravingReveal, uEngravingStrength;
  varying vec3 vEngravingPosition;

  vec3 engravingSample(vec2 p) {
    return texture2D(uEngravingField, p / ${FIELD_EXTENT} + 0.5).rgb;
  }

  float engravingDistance(vec3 field) { return (field.r - 0.5) * ${DISTANCE_RANGE}; }

  float engravingDepth(vec3 field) {
    float wall = 1.0 - smoothstep(-0.041, 0.0, engravingDistance(field));
    return wall * (0.78 + 0.22 * field.b) - field.g * wall * 0.045;
  }
`

const reliefSurface = `
  float engravingMask = 0.0;
  float engravingOcclusion = 0.0;
  float engravingShadow = 0.0;
  vec3 engravingBump = vec3(0.0);
  vec3 engravingGlow = vec3(0.0);
  vec2 engravingXY = vEngravingPosition.xy;
  vec2 coordDx = dFdx(engravingXY), coordDy = dFdy(engravingXY);
  vec3 surfaceDx = dFdx(-vViewPosition), surfaceDy = dFdy(-vViewPosition);
  if (uEngravingStrength > 0.001 && vEngravingPosition.z > 0.48 &&
      max(abs(engravingXY.x), abs(engravingXY.y)) < 0.56) {
    vec3 entry = engravingSample(engravingXY);
    float edgeWidth = clamp((length(coordDx) + length(coordDy)) * 0.4, 0.0015, 0.011);
    float mouth = engravingDistance(entry);
    engravingMask = (1.0 - smoothstep(-edgeWidth, edgeWidth, mouth)) * uEngravingStrength;
    if (engravingMask > 0.001) {
      // Convert view-space directions to coordinates on the original rock.
      // Derivatives include the current rotation of each fractured piece.
      vec3 face = normalize(cross(surfaceDx, surfaceDy));
      vec3 reciprocalX = cross(surfaceDy, face);
      vec3 reciprocalY = cross(face, surfaceDx);
      float area = max(dot(surfaceDx, reciprocalX), 1e-12);
      vec3 gradX = (coordDx.x * reciprocalX + coordDy.x * reciprocalY) / area;
      vec3 gradY = (coordDx.y * reciprocalX + coordDy.y * reciprocalY) / area;
      float reliefDepth = uEngravingDepth * uEngravingStrength;
      vec3 eye = normalize(vViewPosition);
      vec2 ray = -vec2(dot(gradX, eye), dot(gradY, eye)) * reliefDepth / max(dot(face, eye), 0.25);

      // Follow the ray through the opening. The near wall hides the floor
      // when the camera looks across the cut.
      float lower = 0.0, upper = 1.0;
      for (int i = 1; i <= 14; i++) {
        float stepDepth = float(i) / 14.0;
        if (stepDepth >= engravingDepth(engravingSample(engravingXY + ray * stepDepth))) {
          upper = stepDepth;
          break;
        }
        lower = stepDepth;
      }
      for (int i = 0; i < 4; i++) {
        float mid = (lower + upper) * 0.5;
        if (mid >= engravingDepth(engravingSample(engravingXY + ray * mid))) upper = mid;
        else lower = mid;
      }
      float hit = (lower + upper) * 0.5;
      vec2 cut = engravingXY + ray * hit;
      vec3 mineral = engravingSample(cut);
      vec2 tap = vec2(clamp(edgeWidth, 0.005, 0.011), 0.0);
      float slopeX = engravingDepth(engravingSample(cut + tap.xy)) - engravingDepth(engravingSample(cut - tap.xy));
      float slopeY = engravingDepth(engravingSample(cut + tap.yx)) - engravingDepth(engravingSample(cut - tap.yx));
      engravingBump = (gradX * slopeX + gradY * slopeY) * (reliefDepth / (2.0 * tap.x));
      engravingOcclusion = smoothstep(0.06, 0.85, hit);

      #if NUM_DIR_LIGHTS > 0
        vec3 keyLight = directionalLights[0].direction;
        // Trace out toward the main light to let the cut cast its own shadow.
        vec2 lightRay = vec2(dot(gradX, keyLight), dot(gradY, keyLight)) * reliefDepth / max(dot(face, keyLight), 0.20);
        for (int i = 1; i <= 5; i++) {
          float t = float(i) / 5.0;
          float blocker = hit * (1.0 - t) - engravingDepth(engravingSample(cut + lightRay * hit * t));
          engravingShadow = max(engravingShadow, smoothstep(0.015, 0.12, blocker));
        }
      #endif

      float deposit = mineral.g * smoothstep(0.15, 0.40, hit) * smoothstep(0.16, 0.70, mineral.b);
      engravingGlow = vec3(0.009, 0.12, 0.43) * deposit * engravingMask * uEngravingReveal;
      vec3 stone = diffuseColor.rgb * (0.75 + 0.30 * mineral.b);
      stone = mix(stone * 1.13, stone * vec3(0.60, 0.65, 0.71), engravingOcclusion);
      diffuseColor.rgb = mix(diffuseColor.rgb, stone, engravingMask);
    }
  }
`

export function applyPlanetEngraving(material, engraving, strength = { value: 1 }) {
  const previous = material.onBeforeCompile, key = material.customProgramCacheKey()
  material.onBeforeCompile = shader => {
    previous.call(material, shader)
    Object.assign(shader.uniforms, engraving.uniforms, { uEngravingStrength: strength })
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform mat4 uEngravingFrame;\nvarying vec3 vEngravingPosition;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvEngravingPosition = (uEngravingFrame * vec4(position, 1.0)).xyz;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + reliefField)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + reliefSurface)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize(mix(normal, normalize(nonPerturbedNormal + engravingBump + (normal - nonPerturbedNormal) * 0.35), engravingMask));
      `)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, max(roughnessFactor, 0.85), engravingMask);
      `)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        metalnessFactor *= 1.0 - 0.9 * engravingMask;
      `)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        float stoneShadow = 1.0 - engravingMask * engravingShadow * 0.83;
        reflectedLight.directDiffuse *= stoneShadow;
        reflectedLight.directSpecular *= stoneShadow;
        reflectedLight.indirectDiffuse *= 1.0 - engravingMask * engravingOcclusion * 0.48;
        totalEmissiveRadiance = totalEmissiveRadiance * (1.0 - engravingMask * 0.94) + engravingGlow;
      `)
  }
  material.customProgramCacheKey = () => `${key}-c3-stone-relief`
  material.needsUpdate = true
}
