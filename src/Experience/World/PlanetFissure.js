import * as THREE from 'three'

export const WAVE_SLOPE = -0.36
export const WAVE_HEIGHT = 0.29
export const WAVE_ANGLE = Math.atan(WAVE_SLOPE)

export function createFissureUniforms(radius, homeQuaternion) {
  const axis = (x, y, z) => new THREE.Vector3(x, y, z).applyQuaternion(homeQuaternion).divideScalar(radius)
  return {
    uFissureUp: { value: axis(0, 1, 0) },
    uFissureRight: { value: axis(1, 0, 0) },
    uFissureFront: { value: axis(0, 0, 1) },
    uFissureOpen: { value: 0 },
    uFissureHeat: { value: 0 },
    uFissureWeb: { value: 0 },
    uFissureTouch: { value: new THREE.Vector4(0, 0, 1, 0) },
  }
}

// The two vertex channels describe actual large and small joints. A pressure
// front travels through those joints in rest space, even on reverse scroll.
export function applyPlanetFissure(material, uniforms) {
  const previous = material.onBeforeCompile
  const key = material.customProgramCacheKey()
  material.onBeforeCompile = shader => {
    previous.call(material, shader)
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec2 fault;
        uniform vec3 uFissureUp, uFissureRight, uFissureFront;
        varying vec3 vFissure;
        varying vec2 vJoints;
      `)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 rest = (modelMatrix * vec4(position, 1.0)).xyz;
        vFissure = vec3(dot(rest, uFissureRight), dot(rest, uFissureUp), dot(rest, uFissureFront));
        vJoints = fault;
      `)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uFissureOpen, uFissureHeat, uFissureWeb;
        uniform vec4 uFissureTouch;
        varying vec3 vFissure;
        varying vec2 vJoints;
      `)
      .replace('#include <opaque_fragment>', `
        float brushDistance = distance(uFissureTouch.xyz, vFissure);
        float pressure = clamp(uFissureTouch.w, 0., 1.);
        float spread = .17 + .39 * pressure;
        float hover = (1. - smoothstep(.01, spread, brushDistance)) * pressure * (1. - uFissureWeb);
        vec2 jointWidth = min(vec2(.19), fwidth(vJoints.xy) * .38);
        if (uFissureHeat > 0. || hover > 0.) {
          float reach = distance(vFissure, vec3(-.54, .41, .73));
          // Dense pockets retard the front. Secondary joints ignite behind it.
          float delay = .16 * sin(dot(vFissure, vec3(14., -7., 8.)));
          #ifdef CRUST_BASALT
            delay += (dust - .5) * .24;
          #endif
          float pulse = uFissureWeb * 2.65 - reach + delay;
          // A short secondary front travels along the smaller joints.
          float echoTime = pulse - .41 - .19 * vJoints.x + .08 * delay;
          float echoBand = 1. - smoothstep(.012, .19, abs(echoTime));
          float arrival = smoothstep(-.17, .31, pulse);
          float fracture = arrival * uFissureHeat;
          float branchTime = pulse + .09 * sin(dot(vFissure, vec3(-19.,31.,7.)));
          float secondary = smoothstep(.13, .53, branchTime);
          float branch = smoothstep(.63 - jointWidth.y, .97 + jointWidth.y, vJoints.y)
            * (.27 + .43 * uFissureOpen) * max(secondary, hover);
          float seam = max(smoothstep(.63 - jointWidth.x, .98 + jointWidth.x, vJoints.x), branch);
          float halo = max(vJoints.x * .22, vJoints.y * .09);
          float flicker = .55 + .25 * sin(dot(vFissure, vec3(28., 17., 41.)));
          outgoingLight *= 1. + hover * .58 - uFissureOpen * .28;
          float front = 1. - smoothstep(.0, .13, abs(pulse - .07));
          float wake = 1. - smoothstep(.03, .28, abs(branchTime - .42));
          float bounce = uFissureOpen * arrival * (halo + .25 * seam);
          float penumbra = smoothstep(.06, .57, max(vJoints.x, .64 * vJoints.y));
          bounce += penumbra * (.37 + .23 * flicker) * arrival * uFissureHeat;
          float precursor = smoothstep(-.39, -.09, pulse) * (1. - arrival);
          float cooling = secondary * (1. - smoothstep(.58, 1.24, branchTime));
          bounce += uFissureHeat * penumbra * (.24 * precursor + .31 * cooling * flicker);
          outgoingLight += vec3(.11,.43,.91) * uFissureHeat * echoBand *
            (.7 * branch + .17 * penumbra) * (.6 + .4 * flicker);
          outgoingLight += vec3(.06,.21,.43) * bounce;
          outgoingLight += vec3(.09,.34,.65) * (front * seam + wake * branch * .84) * uFissureHeat;
          outgoingLight += vec3(.13, .59, 1.39) * (seam + halo) * (fracture + hover * .37) * flicker;
          #ifdef USE_EMISSIVEMAP
            vec3 trace = texture2D(emissiveMap, vEmissiveMapUv).rgb;
            float baked = max(trace.r, max(trace.g, trace.b));
            outgoingLight += vec3(.055, .29, .80) * baked * (fracture + hover * .74);
          #endif
        }
        #include <opaque_fragment>
      `)
  }
  material.customProgramCacheKey = () => `${key}-fault-propagation-v3`
}
