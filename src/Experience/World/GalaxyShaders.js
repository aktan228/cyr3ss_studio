export const GALAXY_NOISE_SIZE = 256

export const surfaceVertex = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const common = `
  uniform sampler2D uPhoto;
  uniform sampler2D uNoise;
  uniform float uReveal;
  uniform float uTime;
  uniform float uMotion;
  uniform float uAtmosphereBlur;
  varying vec2 vUv;
  float border(vec2 uv) {
    vec2 edge = smoothstep(vec2(0.0), vec2(0.12), uv)
              * (1.0 - smoothstep(vec2(0.88), vec2(1.0), uv));
    return edge.x * edge.y;
  }
  float galaxyLuminance(vec3 color) { return dot(color, vec3(0.2126, 0.7152, 0.0722)); }
  float noise(vec2 p) {
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    // Sample the four lattice values with one bilinear texture lookup.
    return texture2D(uNoise, (floor(p) + f + 0.5) / ${GALAXY_NOISE_SIZE}.0).r;
  }
  float wisps(vec2 p) {
    float value = 0.0;
    float weight = 0.5;
    for (int i = 0; i < 4; i++) {
      float octave = noise(p);
      // Suppress only the finest undulations in fast flight. Blending
      // towards the mean keeps the overall amount of light unchanged.
      if (i == 3) octave = mix(octave, .5, uAtmosphereBlur);
      value += octave * weight;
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
    vec3 photo = texture2D(uPhoto, vUv, uAtmosphereBlur).rgb;
    float light = galaxyLuminance(photo);
    float radius = length((vUv - vec2(0.501, 0.511)) * vec2(1.0, 1.32));
    float arms = smoothstep(0.05, 0.16, radius) * (1.0 - smoothstep(0.42, 0.65, radius));
    float mask = smoothstep(0.015, 0.14, light) * arms * border(vUv);
    if (mask <= 0.0) discard;
    float density = wisps(vUv * 22.0 + vec2(uLayer * 8.3, uTime * 0.006 * uMotion));
    float strands = smoothstep(0.38, 0.7, density);
    vec3 emission = pow(photo, vec3(0.8)) * 0.7;
    vec3 color = mix(emission, vec3(0.08, 0.055, 0.036), uAbsorption);
    float alpha = mask * strands * mix(0.19, 0.25, uAbsorption) * uReveal;
    gl_FragColor = vec4(color, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export const mistFragment = `
  ${common}
  uniform float uLayer;
  uniform float uExtent;
  void main() {
    vec2 centered = vUv - vec2(0.501, 0.511);
    vec2 p = centered * vec2(1.0, 1.32);
    float worldRadius = length(p) * uExtent;
    // Even the largest possible warp cannot bring these pixels into the mist.
    if (worldRadius <= 0.08 || worldRadius >= 1.13) discard;
    vec2 drift = vec2(uTime * 0.003, -uTime * 0.002);
    vec2 warp = vec2(wisps(p * 7.0 + uLayer * 3.7 + drift),
                     wisps(p * 7.0 - uLayer * 5.1 - drift));
    float cloud = wisps(p * 18.0 + warp * 3.8 + drift + uLayer * 8.3);
    float strands = smoothstep(0.18, 0.78, cloud);
    // Sample expanded coordinates so the mist follows M81's luminous arms.
    vec2 photoUv = centered * uExtent + vec2(0.501, 0.511);
    vec3 photo = texture2D(uPhoto, clamp(photoUv, 0.0, 1.0), uAtmosphereBlur).rgb;
    float arms = smoothstep(0.015, 0.18, galaxyLuminance(photo));
    float envelope = smoothstep(0.08, 0.22, worldRadius)
      * (1.0 - smoothstep(0.46, 1.08, worldRadius + (warp.x - 0.5) * 0.10));
    // Open a soft clearing around the nucleus without weakening the outer mist.
    float centerClearance = mix(0.08, 1.0, smoothstep(0.12, 0.36, worldRadius));
    float density = strands * envelope * mix(0.65, 1.0, arms) * centerClearance;
    vec3 color = mix(vec3(0.025, 0.14, 0.46), vec3(0.32, 0.57, 0.83), cloud);
    float alpha = density * border(vUv) * uReveal * 0.20 / (1.0 + uLayer * 0.20);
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
