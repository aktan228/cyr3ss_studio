import * as THREE from 'three'
import { applyRockSurface } from './RockSurface.js'

export const CRACKING_SHELL_END = 0.46
export const SHARD_HANDOFF_START = 0.385

export function shardHandoff(progress) {
  return THREE.MathUtils.smootherstep(progress, SHARD_HANDOFF_START, CRACKING_SHELL_END)
}

export function crackingPhases(progress) {
  return {
    crack: THREE.MathUtils.smoothstep(progress, 0, 0.38),
    release: THREE.MathUtils.smoothstep(progress, 0.42, 0.76),
  }
}

export function applyCrackingMotion(material, uniforms) {
  material.defines = { ...material.defines, CRACKING_MOTION: 1 }
  const previous = material.onBeforeCompile, key = material.customProgramCacheKey()
  material.onBeforeCompile = shader => {
    previous.call(material, shader)
    Object.assign(shader.uniforms, uniforms)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uShardHandoff;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        float pixel = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
        if (pixel < uShardHandoff) discard;`)
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `
      #include <common>
      attribute vec3 fractureCenter, fractureAxis, fractureParams;
      attribute vec3 asteroidPosition, asteroidNormal;
      uniform float uCrack, uRelease;
      vec3 crackingRotate(vec3 v) {
        vec3 axis = normalize(fractureAxis);
        float release = smoothstep(fractureParams.y * 1.8, 1.0, uRelease);
        float angle = release * (2.5 + fractureParams.x * 2.5);
        float c = cos(angle), s = sin(angle);
        return v * c + cross(axis, v) * s + axis * dot(axis, v) * (1.0 - c);
      }
    `)
    shader.vertexShader = shader.vertexShader.replace('#include <beginnormal_vertex>', `
      #include <beginnormal_vertex>
      vec3 rockNormal = mix(objectNormal, asteroidNormal, smoothstep(fractureParams.y * 1.8, 1.0, uRelease));
      if (length(rockNormal) < 0.001) rockNormal = asteroidNormal;
      objectNormal = crackingRotate(normalize(rockNormal));
      #ifdef USE_TANGENT
        objectTangent = crackingRotate(objectTangent);
      #endif
    `)
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      float localCrack = smoothstep(fractureParams.y * 1.5, 1.0, uCrack);
      float release = smoothstep(fractureParams.y * 1.8, 1.0, uRelease);
      vec3 rockPosition = mix(position, asteroidPosition, release);
      #ifdef PLANET_ENGRAVING
        vEngravingStrength = 1.0 - release;
        rockPosition += (engravedSurface(position, normal) - position) * (1.0 - release);
      #endif
      // Tiny fissures first; only the later release launches and spins the rocks.
      vec3 center = fractureCenter * (1.0 + localCrack * 0.075 + pow(release, 1.4) * 65.0);
      transformed = crackingRotate(rockPosition - fractureCenter) + center;
      #ifdef ROCK_SURFACE
        vRockPosition = rockPosition;
      #endif
    `)
  }
  material.customProgramCacheKey = () => `${key}-crack-shell-handoff-v5`
  material.needsUpdate = true
}

export default class CrackingShell {
  constructor(asset, source) {
    this.asset = asset
    this.uniforms = { uCrack: { value: 0 }, uRelease: { value: 0 }, uShardHandoff: { value: 0 } }
    const crust = source.clone()
    crust.defines = { ...source.defines }
    crust.onBeforeCompile = source.onBeforeCompile
    crust.customProgramCacheKey = source.customProgramCacheKey
    const rock = new THREE.MeshStandardMaterial({ color: 0x59616d, roughness: 0.96, metalness: 0.05 })
    applyRockSurface(rock, { glow: true, glowStrength: 0.12 })
    this.materials = [crust, rock]
    for (const material of this.materials) applyCrackingMotion(material, this.uniforms)
    asset.traverse(mesh => {
      if (!mesh.isMesh) return
      for (const [name, original] of Object.entries({ fractureCenter: '_fracture_center', fractureAxis: '_fracture_axis', fractureParams: '_fracture_params', asteroidPosition: '_asteroid_position', asteroidNormal: '_asteroid_normal' })) {
        const attribute = mesh.geometry.getAttribute(original)
        if (!attribute) throw new Error(`Cracking shell missing ${original}`)
        mesh.geometry.setAttribute(name, attribute)
        mesh.geometry.deleteAttribute(original)
      }
      const interior = mesh.material.name.includes('Interior')
      mesh.material.dispose()
      mesh.material = interior ? rock : crust
      mesh.frustumCulled = false
    })
    asset.visible = false
  }

  setProgress(progress) {
    const phases = crackingPhases(progress)
    this.uniforms.uCrack.value = phases.crack
    this.uniforms.uRelease.value = phases.release
    this.uniforms.uShardHandoff.value = shardHandoff(progress)
    this.asset.visible = progress > 0 && progress < CRACKING_SHELL_END
  }
}
