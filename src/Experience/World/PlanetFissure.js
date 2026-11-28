import * as THREE from 'three'

export const WAVE_SLOPE = -0.36
export const WAVE_HEIGHT = 0.29
export const WAVE_ANGLE = Math.atan(WAVE_SLOPE)

// Coordinates are normalized to the planet radius and oriented to the home view.
export const fissureField = `
  float fissureDistance(vec2 p) {
    float segment = p.x * 4.4 + 0.7;
    float bend = mix(sin(floor(segment) * 5.7), sin((floor(segment) + 1.0) * 5.7), fract(segment));
    return abs(p.y - (p.x * ${WAVE_SLOPE} + ${WAVE_HEIGHT}) - bend * 0.085);
  }
`

export function createFissureUniforms(radius, homeQuaternion) {
  return {
    uFissureUp: { value: new THREE.Vector3(0, 1, 0).applyQuaternion(homeQuaternion).divideScalar(radius) },
    uFissureRight: { value: new THREE.Vector3(1, 0, 0).applyQuaternion(homeQuaternion).divideScalar(radius) },
    uFissureOpen: { value: 0 },
    uFissureHeat: { value: 0 },
    uFissureWeb: { value: 0 },
  }
}

export function applyPlanetFissure(material, uniforms) {
  const previous = material.onBeforeCompile
  const key = material.customProgramCacheKey()
  material.onBeforeCompile = shader => {
    previous.call(material, shader)
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        uniform vec3 uFissureUp, uFissureRight;
        varying vec2 vFissure;
      `)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 rest = (modelMatrix * vec4(position, 1.0)).xyz;
        vFissure = vec2(dot(rest, uFissureRight), dot(rest, uFissureUp));
      `)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uFissureOpen, uFissureHeat, uFissureWeb;
        varying vec2 vFissure;
        ${fissureField}
      `)
      .replace('#include <opaque_fragment>', `
        if (uFissureWeb > 0.0) {
          float seam = fissureDistance(vFissure);
          float opening = uFissureOpen * (0.061 + 0.035 * sin(vFissure.x * 5.6 + 0.5));
          if (seam < opening) discard;
          float lip = 1.0 - smoothstep(0.001, 0.055, seam - opening);
          float spread = 1.0 - smoothstep(0.09, mix(0.14, 1.28, uFissureWeb), seam);
          outgoingLight *= 1.0 - uFissureWeb * 0.24;
          #ifdef USE_EMISSIVEMAP
            vec3 bakedCrack = texture2D(emissiveMap, vEmissiveMapUv).rgb;
            float crack = max(bakedCrack.r, max(bakedCrack.g, bakedCrack.b));
            outgoingLight += vec3(0.055, 0.27, 0.9) * crack * spread * uFissureWeb;
          #endif
          outgoingLight += vec3(0.13, 0.40, 1.0) * lip * uFissureHeat * 0.84;
        }
        #include <opaque_fragment>
      `)
  }
  material.customProgramCacheKey = () => `${key}-planet-diagonal-fissure-v2`
}
