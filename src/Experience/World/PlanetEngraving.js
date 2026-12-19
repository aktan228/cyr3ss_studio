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

// Only pixels near the outline need exact distances. Rasterise a narrow
// distance band per edge and fill the sign by scanline parity. No canvas
// readback, font load or full polygon walk for every texel at startup.
function rasterizeGlyph(polygon, size) {
  const scale = size / FIELD_EXTENT
  const px = v => (v + FIELD_EXTENT / 2) * scale - 0.5
  const band = Math.ceil(DISTANCE_RANGE * scale * 0.5)
  const field = new Float32Array(size * size).fill(band * band)
  const crossings = Array.from({ length: size }, () => [])
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[j], b = polygon[i]
    const x0 = px(a.x), x1 = px(b.x), y0 = px(a.y), y1 = px(b.y)
    const dx = x1 - x0, dy = y1 - y0
    const inv = 1 / Math.max(dx * dx + dy * dy, 1e-12)
    const left = Math.max(0, Math.ceil(Math.min(x0, x1)) - band)
    const right = Math.min(size - 1, Math.floor(Math.max(x0, x1)) + band)
    const bottom = Math.max(0, Math.ceil(Math.min(y0, y1)) - band)
    const top = Math.min(size - 1, Math.floor(Math.max(y0, y1)) + band)
    for (let y = bottom; y <= top; y++) {
      if ((y0 > y) !== (y1 > y)) crossings[y].push(x0 + dx * (y - y0) / dy)
      for (let x = left; x <= right; x++) {
        const t = THREE.MathUtils.clamp(((x - x0) * dx + (y - y0) * dy) * inv, 0, 1)
        const sx = x - x0 - t * dx, sy = y - y0 - t * dy
        const k = y * size + x
        field[k] = Math.min(field[k], sx * sx + sy * sy)
      }
    }
  }
  for (let y = 0; y < size; y++) {
    const row = crossings[y].sort((a, b) => a - b)
    let n = 0
    for (let x = 0; x < size; x++) {
      while (x >= row[n]) n++
      const k = y * size + x
      field[k] = Math.sqrt(field[k]) * (n % 2 ? -1 : 1) / scale
    }
  }
  return field
}

function createEngravingField() {
  const size = 256
  const [c, three] = logoContours().map(shape => rasterizeGlyph(shape, size))
  const pixels = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const k = y * size + x
    const px = ((x + 0.5) / size - 0.5) * FIELD_EXTENT
    const py = ((y + 0.5) / size - 0.5) * FIELD_EXTENT
    const distance = Math.min(c[k], three[k])
    const grain = noise(px * 115, py * 115)
    const chip = Math.max(0, noise(px * 48, py * 63) - 0.55) * 0.016
    const chippedDistance = distance - chip + (grain - 0.5) * 0.003
    pixels[k * 4] = Math.round(THREE.MathUtils.clamp(0.5 + chippedDistance / DISTANCE_RANGE, 0, 1) * 255)
    pixels[k * 4 + 1] = distance < 0.02 ? Math.round(fractureVein(px, py) * 255) : 0
    pixels[k * 4 + 2] = Math.round((grain * 0.48 + noise(px * 31, py * 34) * 0.52) * 255)
    pixels[k * 4 + 3] = c[k] < three[k] ? 0 : 255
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
    uEngravingTouch: { value: new THREE.Vector4(0, 0, 1, 0) },
  }
  return { uniforms, dispose() { uniforms.uEngravingField.value.dispose() } }
}

const reliefField = `
  uniform sampler2D uEngravingField;
  uniform float uEngravingDepth, uEngravingReveal;
  varying vec3 vMark;
  uniform vec4 uEngravingTouch;
  varying vec3 vEngravingPosition;

  vec4 engravingSample(vec2 p) {
    return textureLod(uEngravingField, p / ${FIELD_EXTENT} + 0.5, 0.0);
  }

  float engravingDistance(vec4 field) { return (field.r - 0.5) * ${DISTANCE_RANGE}; }

  float engravingDepth(vec4 field) {
    float wall = 1.0 - smoothstep(-0.021, 0.0, engravingDistance(field));
    return wall * (0.93 + 0.07 * field.b) - field.g * wall * 0.045;
  }
`

const reliefSurface = `
  float engravingMask = 0.0;
  float engravingOcclusion = 0.0;
  float engravingShadow = 0.0;
  vec3 engravingBump = vec3(0.0);
  vec3 engravingGlow = vec3(0.0);
  vec2 engravingXY = vMark.y > 0.5 ? vEngravingPosition.xy : vEngravingPosition.xy * 1.025 + vec2(-0.022, 0.022);
  vec2 coordDx = dFdx(engravingXY), coordDy = dFdy(engravingXY);
  vec3 surfaceDx = dFdx(-vViewPosition), surfaceDy = dFdy(-vViewPosition);
  if (vMark.x > 0.001 && vEngravingPosition.z > 0.48 &&
      max(abs(engravingXY.x), abs(engravingXY.y)) < 0.56) {
    vec4 entry = engravingSample(engravingXY);
    float edgeWidth = clamp((length(coordDx) + length(coordDy)) * 0.4, 0.0015, 0.011);
    float mouth = engravingDistance(entry);
    if (vMark.y > 0.5 && abs(entry.a - (vMark.y - 1.0)) > 0.5) mouth = 1.;
    float lip = (1.0 - smoothstep(0.0, 0.022, abs(mouth))) * vMark.x;
    float flake = smoothstep(.22, .76, entry.b);
    diffuseColor.rgb *= 1.0 - lip * (.38 + .31 * flake);
    // Light caught on the broken outer lip, beyond the parallax opening.
    float proximity = vMark.y < .5 ? uEngravingTouch.w *
      (1. - smoothstep(.03, .32, distance(uEngravingTouch.xyz, vEngravingPosition))) : 0.;
    float spill = lip * smoothstep(-edgeWidth, edgeWidth, mouth) * (.32 + .68 * flake);
    engravingGlow = vec3(.026, .105, .21) * spill * uEngravingReveal * (.5 + proximity);
    engravingMask = (1.0 - smoothstep(-edgeWidth, edgeWidth, mouth)) * vMark.x;
    if (engravingMask > 0.001) {
      // Convert view-space directions to coordinates on the original rock.
      // Derivatives include the current rotation of each fractured piece.
      vec3 face = normalize(cross(surfaceDx, surfaceDy));
      vec3 reciprocalX = cross(surfaceDy, face);
      vec3 reciprocalY = cross(face, surfaceDx);
      float area = max(dot(surfaceDx, reciprocalX), 1e-12);
      vec3 gradX = (coordDx.x * reciprocalX + coordDy.x * reciprocalY) / area;
      vec3 gradY = (coordDx.y * reciprocalX + coordDy.y * reciprocalY) / area;
      float reliefDepth = uEngravingDepth * vMark.x * vMark.z * 0.51;
      vec3 eye = normalize(vViewPosition);
      vec2 ray = -vec2(dot(gradX, eye), dot(gradY, eye)) * reliefDepth / max(dot(face, eye), 0.25);

      // Follow the ray through the opening. The near wall hides the floor
      // when the camera looks across the cut.
      float lower = 0.0, upper = 1.0;
      for (int i = 1; i <= 7; i++) {
        float stepDepth = float(i) / 7.0;
        if (stepDepth >= engravingDepth(engravingSample(engravingXY + ray * stepDepth))) {
          upper = stepDepth;
          break;
        }
        lower = stepDepth;
      }
      for (int i = 0; i < 3; i++) {
        float mid = (lower + upper) * 0.5;
        if (mid >= engravingDepth(engravingSample(engravingXY + ray * mid))) upper = mid;
        else lower = mid;
      }
      float hit = (lower + upper) * 0.5;
      vec2 cut = engravingXY + ray * hit;
      vec4 mineral = engravingSample(cut);
      vec2 tap = vec2(clamp(edgeWidth, 0.005, 0.011), 0.0);
      float slopeX = engravingDepth(engravingSample(cut + tap.xy)) - engravingDepth(engravingSample(cut - tap.xy));
      float slopeY = engravingDepth(engravingSample(cut + tap.yx)) - engravingDepth(engravingSample(cut - tap.yx));
      engravingBump = (gradX * slopeX + gradY * slopeY) * (reliefDepth / (2.0 * tap.x));
      engravingOcclusion = smoothstep(0.06, 0.85, hit);

      #if NUM_DIR_LIGHTS > 0
        vec3 keyLight = directionalLights[0].direction;
        // Trace out toward the main light to let the cut cast its own shadow.
        vec2 lightRay = vec2(dot(gradX, keyLight), dot(gradY, keyLight)) * reliefDepth / max(dot(face, keyLight), 0.20);
        for (int i = 1; i <= 3; i++) {
          float t = float(i) / 3.0;
          float blocker = hit * (1.0 - t) - engravingDepth(engravingSample(cut + lightRay * hit * t));
          engravingShadow = max(engravingShadow, smoothstep(0.015, 0.12, blocker));
        }
      #endif

      float inset = smoothstep(0.65, 0.94, hit);
      float deposit = mineral.g * inset * smoothstep(0.16, 0.70, mineral.b);
      float touch = (vMark.y < .5 ? uEngravingTouch.w : 0.) * (1.0 - smoothstep(0.01, 0.45,
        distance(uEngravingTouch.xyz, vEngravingPosition)));
      vec3 quartz = mix(vec3(0.54, 0.74, 0.86), vec3(0.065, 0.355, 0.82), mineral.a);
      float quartzBand = smoothstep(.38,.74,mineral.b) * smoothstep(.18,.9,hit);
      float facet = (.50 + mineral.b * .62 + .17 * quartzBand) * (1. - engravingShadow * .39);
      float wall = (1. - inset) * smoothstep(.08, .51, hit);
      float wornEdge = wall * smoothstep(.28, .8, mineral.b) * (1. - engravingShadow);
      engravingOcclusion = min(1., engravingOcclusion + wall * (.21 + .18 * engravingShadow));
      engravingBump *= 1. + wall * (.18 - .28 * mineral.g);
      engravingGlow += quartz * wornEdge * (.045 + .15 * touch) * engravingMask * uEngravingReveal;
      engravingGlow += quartz * wall * (.026 + .08 * proximity) * engravingMask * uEngravingReveal;
      engravingGlow += (quartz * (0.06 + 0.68 * inset + touch * 0.48) * facet
          + vec3(0.12, 0.43, 0.80) * deposit) * engravingMask * uEngravingReveal;
      vec3 stone = mix(diffuseColor.rgb * (.25 + .21 * flake), quartz * facet * (.41 + .13 * quartzBand), inset);
      diffuseColor.rgb = mix(diffuseColor.rgb, stone, engravingMask);
    }
  }
`

export function applyPlanetEngraving(material, engraving, strength = { value: 1 }, marks = null) {
  if (marks) material.defines = { ...material.defines, SHARD_INLAYS: 1 }
  const previous = material.onBeforeCompile, key = material.customProgramCacheKey()
  material.onBeforeCompile = shader => {
    previous.call(material, shader)
    Object.assign(shader.uniforms, engraving.uniforms, marks, { uEngravingStrength: strength })
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `
        #include <common>
        uniform mat4 uEngravingFrame;
        uniform float uEngravingStrength;
        varying vec3 vEngravingPosition, vMark;
        #ifdef SHARD_INLAYS
          uniform mat4 uInlayFrames[2];
          uniform vec3 uInlay;
        #endif
      `)
      .replace('#include <uv_vertex>', `
        #include <uv_vertex>
        vMark = vec3(uEngravingStrength, 0., 1.);
        vEngravingPosition = (uEngravingFrame * vec4(position, 1.0)).xyz;
        #ifdef SHARD_INLAYS
          if (fractureParams.z > .5 && uInlay.x > 0.) {
            int id = int(fractureParams.z);
            float depth = id == 1 ? uInlay.y : uInlay.z;
            vMark = vec3(depth > 0. ? uInlay.x : 0., float(id), depth);
            vEngravingPosition = (uInlayFrames[id - 1] * vec4(position, 1.)).xyz;
          }
        #endif
      `)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + reliefField)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + reliefSurface)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize(mix(normal, normalize(nonPerturbedNormal + engravingBump + (normal - nonPerturbedNormal) * 0.35), engravingMask));
      `)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.58, engravingMask);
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
  material.customProgramCacheKey = () => `${key}-c3-mineral-inlay-v2`
  material.needsUpdate = true
}
