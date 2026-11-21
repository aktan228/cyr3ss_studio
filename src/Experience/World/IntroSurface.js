// Texture-preserving PBR finish for the downloaded intro models.
import * as THREE from 'three'

export function applyIntroSurface(material, { planet = false, sunDirection } = {}) {
  material.roughness = planet ? 0.86 : 0.94
  material.metalness = 0
  material.normalScale?.setScalar(planet ? 0.45 : 0.85)
  material.onBeforeCompile = shader => {
    if (sunDirection) shader.uniforms.uIntroSun = { value: sunDirection }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vIntroSurface;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvIntroSurface = position;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vIntroSurface;
        ${sunDirection ? 'uniform vec3 uIntroSun;' : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float mineral = sin(vIntroSurface.x * 31.0 + sin(vIntroSurface.z * 27.0))
                      * sin(vIntroSurface.y * 37.0 + vIntroSurface.z * 11.0);
        diffuseColor.rgb *= 0.96 + mineral * 0.035;`)
      .replace('#include <opaque_fragment>', sunDirection ? `
        vec3 sunView = normalize(mat3(viewMatrix) * uIntroSun);
        float cosine = dot(normal, sunView);
        // A small fill keeps the night side readable. The moving viewer sees
        // different phases of the same lit hemisphere.
        float day = max(cosine, 0.0);
        day *= smoothstep(-0.025, 0.06, cosine);
        outgoingLight = diffuseColor.rgb * (vec3(0.074, 0.091, 0.13)
          + vec3(2.10, 1.91, 1.67) * day);
        #include <opaque_fragment>` : `
        float edge = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.5);
        outgoingLight += vec3(0.08, 0.24, 0.46) * edge * ${planet ? '0.24' : '0.075'};
        #include <opaque_fragment>`)
  }
  material.customProgramCacheKey = () => `intro-imported-v2-${sunDirection ? 'direct-sun' : planet ? 'planet' : 'rock'}`
  material.needsUpdate = true
}

export function applyBeltShadow(material, sunDirection, center, radius) {
  const previous = material.onBeforeCompile
  const key = material.customProgramCacheKey()
  material.onBeforeCompile = shader => {
    previous.call(material, shader)
    shader.uniforms.uBeltSun = { value: sunDirection }
    shader.uniforms.uBeltPlanetCenter = { value: center }
    shader.uniforms.uBeltPlanetRadius = { value: radius }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBeltWorldPosition;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vBeltWorldPosition = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vBeltWorldPosition;
        uniform vec3 uBeltSun, uBeltPlanetCenter;
        uniform float uBeltPlanetRadius;`)
      .replace('#include <opaque_fragment>', `
        vec3 fromPlanet = vBeltWorldPosition - uBeltPlanetCenter;
        float alongSun = dot(fromPlanet, uBeltSun);
        float rayDistance = length(fromPlanet - uBeltSun * alongSun);
        float penumbra = 0.36 + max(-alongSun, 0.0) * 0.022;
        float occlusion = (1.0 - smoothstep(-1.0, 0.0, alongSun))
          * (1.0 - smoothstep(uBeltPlanetRadius - penumbra, uBeltPlanetRadius + penumbra, rayDistance));
        outgoingLight *= mix(1.0, 0.16, occlusion);
        #include <opaque_fragment>`)
  }
  material.customProgramCacheKey = () => `${key}-planet-shadow`
  material.needsUpdate = true
}

export function atmosphereMaterial(sunDirection) {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(0x4b9ce5) }, uIntroSun: { value: sunDirection } },
    vertexShader: `varying vec3 vNormalView; varying vec3 vPositionView;
      void main() {
        vNormalView = normalize(normalMatrix * normal);
        vec4 p = modelViewMatrix * vec4(position, 1.0);
        vPositionView = p.xyz;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `uniform vec3 uColor, uIntroSun; varying vec3 vNormalView; varying vec3 vPositionView;
      void main() {
        float facing = abs(dot(normalize(vNormalView), normalize(-vPositionView)));
        float rim = pow(1.0 - facing, 3.0);
        float day = smoothstep(-0.16, 0.24, dot(normalize(vNormalView), normalize(mat3(viewMatrix) * uIntroSun)));
        gl_FragColor = vec4(uColor * rim * 0.55, rim * mix(0.025, 0.30, day));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
}
