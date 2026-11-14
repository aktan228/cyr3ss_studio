// Texture-preserving PBR finish for the downloaded intro models.
import * as THREE from 'three'

export function applyIntroSurface(material, { planet = false } = {}) {
  material.roughness = planet ? 0.86 : 0.94
  material.metalness = 0
  material.normalScale?.setScalar(planet ? 0.45 : 0.85)
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vIntroSurface;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvIntroSurface = position;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vIntroSurface;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float mineral = sin(vIntroSurface.x * 31.0 + sin(vIntroSurface.z * 27.0))
                      * sin(vIntroSurface.y * 37.0 + vIntroSurface.z * 11.0);
        diffuseColor.rgb *= 0.96 + mineral * 0.035;`)
      .replace('#include <opaque_fragment>', `
        float edge = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.5);
        outgoingLight += vec3(0.08, 0.24, 0.46) * edge * ${planet ? '0.24' : '0.075'};
        #include <opaque_fragment>`)
  }
  material.customProgramCacheKey = () => `intro-imported-pbr-v1-${planet ? 'planet' : 'rock'}`
  material.needsUpdate = true
}

export function atmosphereMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(0x4b9ce5) } },
    vertexShader: `varying vec3 vNormalView; varying vec3 vPositionView;
      void main() {
        vNormalView = normalize(normalMatrix * normal);
        vec4 p = modelViewMatrix * vec4(position, 1.0);
        vPositionView = p.xyz;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `uniform vec3 uColor; varying vec3 vNormalView; varying vec3 vPositionView;
      void main() {
        float facing = abs(dot(normalize(vNormalView), normalize(-vPositionView)));
        float rim = pow(1.0 - facing, 3.0);
        gl_FragColor = vec4(uColor * rim * 0.55, rim * 0.3);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
}
