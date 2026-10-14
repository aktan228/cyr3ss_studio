export const surfaceVertex = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const common = `
  uniform sampler2D uPhoto;
  uniform float uReveal;
  uniform float uTime;
  uniform float uMotion;
  varying vec2 vUv;
  float border(vec2 uv) {
    vec2 edge = smoothstep(vec2(0.0), vec2(0.12), uv)
              * (1.0 - smoothstep(vec2(0.88), vec2(1.0), uv));
    return edge.x * edge.y;
  }
  float galaxyLuminance(vec3 color) { return dot(color, vec3(0.2126, 0.7152, 0.0722)); }
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
               mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float wisps(vec2 p) {
    float value = 0.0;
    float weight = 0.5;
    for (int i = 0; i < 4; i++) {
      value += noise(p) * weight;
      p = p * 2.07 + 13.7;
      weight *= 0.5;
    }
    return value;
  }
`

export const photoFragment = `
  ${common}
  void main() {
    vec3 photo = texture2D(uPhoto, vUv).rgb;
    float radius = length((vUv - vec2(0.501, 0.511)) * vec2(1.0, 1.32));
    float core = 1.0 - smoothstep(0.025, 0.19, radius);
    // Keep the nucleus below bloom clipping and retain the photographic dust lanes.
    vec3 color = pow(photo, vec3(0.92)) * mix(0.88, 0.34, core);
    color = color / (1.0 + galaxyLuminance(color) * 0.5);
    gl_FragColor = vec4(color, border(vUv) * uReveal);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export const dustFragment = `
  ${common}
  uniform float uLayer;
  uniform float uAbsorption;
  void main() {
    vec3 photo = texture2D(uPhoto, vUv).rgb;
    float light = galaxyLuminance(photo);
    float radius = length((vUv - vec2(0.501, 0.511)) * vec2(1.0, 1.32));
    float arms = smoothstep(0.05, 0.16, radius) * (1.0 - smoothstep(0.42, 0.65, radius));
    float density = wisps(vUv * 22.0 + vec2(uLayer * 8.3, uTime * 0.006 * uMotion));
    float strands = smoothstep(0.38, 0.7, density);
    float coverage = smoothstep(0.015, 0.14, light) * strands * arms;
    vec3 emission = pow(photo, vec3(0.8)) * 0.7;
    vec3 color = mix(emission, vec3(0.08, 0.055, 0.036), uAbsorption);
    float alpha = coverage * mix(0.19, 0.25, uAbsorption) * border(vUv) * uReveal;
    gl_FragColor = vec4(color, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export const coreFragment = `
  uniform float uReveal;
  uniform float uTime;
  uniform float uMotion;
  varying vec2 vUv;
  void main() {
    float radius = length((vUv - 0.5) * 2.0);
    float glow = exp(-radius * radius * 6.0) * (1.0 - smoothstep(0.55, 1.0, radius));
    float breathe = 1.0 + sin(uTime * 0.45) * 0.04 * uMotion;
    gl_FragColor = vec4(vec3(0.33, 0.245, 0.14), glow * 0.16 * breathe * uReveal);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export const starVertex = `
  attribute vec3 color;
  attribute float aSize;
  attribute float aBrightness;
  uniform float uPixelRatio;
  varying vec3 vColor;
  varying float vBrightness;
  void main() {
    vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
    vColor = color;
    vBrightness = aBrightness;
    gl_PointSize = aSize * uPixelRatio * clamp(115.0 / max(1.0, -viewPosition.z), 0.6, 2.0);
    gl_Position = projectionMatrix * viewPosition;
  }
`

export const starFragment = `
  uniform float uReveal;
  varying vec3 vColor;
  varying float vBrightness;
  void main() {
    float radius = length(gl_PointCoord - 0.5) * 2.0;
    if (radius > 1.0) discard;
    float core = exp(-radius * radius * 16.0);
    float halo = exp(-radius * radius * 4.0) * 0.18;
    float alpha = (core + halo) * (1.0 - smoothstep(0.75, 1.0, radius)) * uReveal;
    gl_FragColor = vec4(vColor * vBrightness, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`
