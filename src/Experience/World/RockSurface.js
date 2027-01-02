import * as THREE from 'three'
import { Config } from '../Config.js'

export function mineralField() {
  const n = 32, pixels = new Uint8Array(n * n * n)
  let seed = 0x0177641b
  for (let i = 0; i < pixels.length; i++) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    pixels[i] = seed >>> 24
  }
  const field = new THREE.Data3DTexture(pixels, n, n, n)
  field.name = 'Basalt inclusions'
  field.format = THREE.RedFormat
  field.wrapR = field.wrapS = field.wrapT = THREE.RepeatWrapping
  field.minFilter = THREE.LinearMipmapLinearFilter
  field.magFilter = THREE.LinearFilter
  field.generateMipmaps = true
  field.needsUpdate = true
  return field
}

export const rockNoiseGLSL = `
      float rockHash(vec3 p) {
        p = fract(p * 0.1031);
        p += dot(p, p.yzx + 33.33);
        return fract((p.x + p.y) * p.z);
      }
      float rockNoise(vec3 p) {
        vec3 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(rockHash(i), rockHash(i+vec3(1,0,0)), f.x),
                       mix(rockHash(i+vec3(0,1,0)), rockHash(i+vec3(1,1,0)), f.x), f.y),
                   mix(mix(rockHash(i+vec3(0,0,1)), rockHash(i+vec3(1,0,1)), f.x),
                       mix(rockHash(i+vec3(0,1,1)), rockHash(i+vec3(1,1,1)), f.x), f.y), f.z);
      }
`

// Mineral grain and optional blue heat in the exposed fracture surfaces.
export function applyRockSurface(material, { glow = false, glowStrength = 1, heat, veins } = {}) {
  const strength = Number.isFinite(glowStrength) ? Math.min(1, Math.max(0, glowStrength)) : 1
  material.defines = { ...material.defines, ROCK_SURFACE: 1 }
  material.onBeforeCompile = shader => {
    shader.uniforms.uRockBump = { value: Config.optics.bumpIntensity }
    if (heat) shader.uniforms.uRockHeat = heat
    if (veins) shader.uniforms.uShardVeins = veins
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRockPosition;')
    shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvRockPosition = position;')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `
      #include <common>
      varying vec3 vRockPosition;
      uniform float uRockBump;
      ${heat ? 'uniform float uRockHeat;' : ''}
      ${veins ? 'uniform float uShardVeins;' : ''}
      ${rockNoiseGLSL}
    `)
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      float mineral = rockNoise(vRockPosition * 16.0);
      // Attenuate subpixel detail on departing fragments, keeping the mean albedo.
      float footprint = max(length(dFdx(vRockPosition)), length(dFdy(vRockPosition)));
      float grit = mix(rockNoise(vRockPosition * 110.0), .5, smoothstep(.5, 1.5, 110.0 * footprint));
      float veins = 1.0 - smoothstep(0.015, 0.07, abs(rockNoise(vRockPosition * 29.0) - 0.5));
      ${glow ? 'float hotVeins = 1.0 - smoothstep(0.025, 0.13, abs(rockNoise(vRockPosition * 38.0) - 0.5));' : ''}
      diffuseColor.rgb *= 0.66 + mineral * 0.43 + grit * 0.14 - veins * 0.12;
    `)
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      float rockLightness = dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722));
      outgoingLight = mix(vec3(rockLightness) * vec3(0.96, 0.99, 1.04), outgoingLight, 0.15);
      ${glow ? `
        float heatPockets = smoothstep(0.40, 0.73, rockNoise(vRockPosition * 12.0));
        // Let mineral grains occlude part of the light inside the seam.
        float pores = (rockHeight - .5) * detail + (mineral - .5) * .48;
        float blueHeat = 0.10 + hotVeins * (0.65 + heatPockets * 1.35) * (1. + .46 * uRockBump * pores);
        ${heat ? 'outgoingLight += vec3(.38,.84,1.55) * uRockHeat * (.48 + mineral * .55);' : ''}
        outgoingLight += vec3(0.0, 0.246, 1.0) * blueHeat * 2.0 * ${veins ? 'uShardVeins' : strength.toFixed(3)};
      ` : ''}
      #include <opaque_fragment>
    `)
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `
      #include <normal_fragment_maps>
      // Differentiate before fading the high frequencies: the fade itself
      // must not introduce ridges at grazing angles.
      float rockHeight = rockNoise(vRockPosition * 64.0);
      float detail = 1.0 - smoothstep(.42, 1.35, 64.0 * footprint);
      vec2 slope = vec2(dFdx(mineral), dFdy(mineral)) * .010
        + vec2(dFdx(rockHeight), dFdy(rockHeight)) * (.008 * detail);
      ${glow ? 'slope -= vec2(dFdx(hotVeins), dFdy(hotVeins)) * (.004 * detail);' : ''}
      vec3 rockDx = dFdx(-vViewPosition), rockDy = dFdy(-vViewPosition);
      vec3 rockR1 = cross(rockDy, normal), rockR2 = cross(normal, rockDx);
      float rockDet = dot(rockDx, rockR1);
      normal = normalize(max(abs(rockDet), 1e-9) * normal - sign(rockDet) * uRockBump * (slope.x * rockR1 + slope.y * rockR2));
    `)
  }
  material.customProgramCacheKey = () => glow ? `blue-hot-rock-interior-v4-${strength}-${!!heat}-${!!veins}` : 'neutral-rock-interior-v1'
}
