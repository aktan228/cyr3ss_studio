import * as THREE from 'three'

export function journeyEffects(progress, reduced = false) {
  if (reduced) return { warp: 0, flash: 0 }
  const smooth = THREE.MathUtils.smoothstep
  return {
    warp: smooth(progress, 0.25, 0.29) * (1 - smooth(progress, 0.39, 0.47)),
    flash: 0,
  }
}

export const HyperShiftShader = {
  uniforms: {
    tDiffuse: { value: null }, uWarp: { value: 0 }, uFlash: { value: 0 },
    uTravel: { value: 0 }, uAspect: { value: 1 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uWarp, uFlash, uTravel, uAspect;
    varying vec2 vUv;
    float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
    void main() {
      vec2 delta = vUv - 0.5;
      vec2 p = delta * vec2(uAspect, 1.0);
      float radius = length(p);
      vec3 scene = texture2D(tDiffuse, vUv).rgb * 0.4;
      for (int i = 1; i <= 4; i++) {
        scene += texture2D(tDiffuse, 0.5 + delta * (1.0 - float(i) * 0.038 * uWarp)).rgb * 0.15;
      }
      float angle = atan(p.y, p.x);
      float sector = (angle + 3.14159265) * 24.0;
      float id = floor(sector);
      float width = abs(fract(sector) - 0.5);
      float ray = 1.0 - smoothstep(0.012, 0.055, width);
      float travel = fract(radius * (1.1 + hash(id) * 1.8) - uTravel * 22.0 + hash(id + 5.0));
      float trail = smoothstep(0.22, 0.8, travel) * (1.0 - smoothstep(0.93, 1.0, travel));
      float streaks = ray * trail * smoothstep(0.06, 0.3, radius) * (0.4 + hash(id * 3.0));
      vec3 tunnel = vec3(0.003, 0.012, 0.035) + vec3(0.13, 0.48, 0.85) * streaks;
      tunnel += vec3(0.02, 0.07, 0.13) * exp(-radius * 7.0);
      // Full tunnel at the peak conceals the offscreen repositioning of the rocks.
      vec3 color = mix(scene, tunnel, uWarp);
      gl_FragColor = vec4(color, 1.0);
    }
  `,
}
