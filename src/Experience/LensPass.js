import * as THREE from 'three'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { Config } from './Config.js'
import LensMotion from './LensMotion.js'

// Work in the scene's linear HDR buffer. Keep display conversion last, and
// leave the DOM, the loader and the contact panel out of the filter entirely.
const fragmentShader = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D tDiffuse, tDepth;
  uniform vec2 uTexel;
  uniform float uEdge;
  uniform mat4 uInvProjection, uViewToPrevious;
  uniform float uShutter, uTrailLimit, uDispersion;
  uniform bool uBurstMotion;
  uniform vec3 uCenters[3], uShifts[3];

  // A bounded proxy for perceived brightness keeps emissive highlights from
  // driving the edge search across an entire fracture.
  float luma(vec3 c) { return max(0., dot(c, vec3(.2126, .7152, .0722))); }
  float lightness(vec3 c) {
    float y = luma(c);
    return sqrt(y / (.65 + y));
  }
  float sampleLight(vec2 uv) { return lightness(texture2D(tDiffuse, uv).rgb); }

  // Follow the half-pixel contour in both directions. An endpoint on our
  // side of the contour should not bleed the opposite surface into this one.
  float endpoint(vec2 uv, vec2 stepUV, float middle, float slope) {
    float distancePx = 1.;
    for (int i = 0; i < 4; i++) {
      float delta = luma(texture2D(tDiffuse, uv + stepUV * distancePx).rgb) - middle;
      if (abs(delta) > .22 * abs(slope)) return delta * slope > 0. ? distancePx : -distancePx;
      distancePx += 1. + float(i);
    }
    return 11.;
  }

  vec3 resolveEdge(vec3 color, float depth) {
    if (uEdge <= 0.) return color;
    vec2 dx = vec2(uTexel.x, 0.), dy = vec2(0., uTexel.y);
    float m = lightness(color);
    float n = sampleLight(vUv + dy), s = sampleLight(vUv - dy);
    float e = sampleLight(vUv + dx), w = sampleLight(vUv - dx);
    float high = max(m, max(max(n,s), max(w,e)));
    float contrast = high - min(m, min(min(n,s), min(w,e)));
    if (contrast < max(.052, high * .16)) return color;
    // Sky layers don't write depth. Leave their pinprick stars intact, but
    // cover both sides of silhouettes against space.
    if (depth >= 1. && min(min(texture2D(tDepth,vUv+dx).r, texture2D(tDepth,vUv-dx).r),
                          min(texture2D(tDepth,vUv+dy).r, texture2D(tDepth,vUv-dy).r)) >= 1.) return color;

    float ne = sampleLight(vUv+dx+dy), nw = sampleLight(vUv-dx+dy);
    float se = sampleLight(vUv+dx-dy), sw = sampleLight(vUv-dx-dy);
    float x = abs(w+e-2.*m)*2. + abs(nw+ne-2.*n) + abs(sw+se-2.*s);
    float y = abs(n+s-2.*m)*2. + abs(nw+sw-2.*w) + abs(ne+se-2.*e);
    bool vertical = x > y;
    vec2 across = vertical ? dx : dy;
    vec2 along = vertical ? dy : dx;
    float a = vertical ? e : n, b = vertical ? w : s;
    if (abs(b-m) > abs(a-m)) { across = -across; a = b; }
    float slope = a - m;
    if (abs(slope) < .25 * contrast) return color;
    vec2 mid = vUv + across * .5;
    // Bilinear sampling happens in linear light. Compare against the same
    // midpoint, especially on the very bright rim against a black sky.
    float midLight = luma(texture2D(tDiffuse, mid).rgb);
    float linearSlope = (midLight - luma(color)) * 2.;
    float left = endpoint(mid, -along, midLight, linearSlope);
    float right = endpoint(mid, along, midLight, linearSlope);
    float nearest = abs(left) < abs(right) ? left : right;
    float coverage = nearest > 0. ? .5 - nearest / (abs(left) + abs(right)) : 0.;
    // At 45 degrees the two endpoints are equidistant. Recover coverage
    // from the local gradient, rejecting isolated points and parallel rows.
    vec2 g = abs(vec2(e-w, n-s) + .5 * vec2(ne+se-nw-sw, ne+nw-se-sw));
    float diagonal = min(g.x,g.y) / max(max(g.x,g.y), contrast);
    coverage = max(coverage, .20 * smoothstep(.45, .94, diagonal));
    float mean = ((n+s+e+w)*2. + ne+se+nw+sw) / 12.;
    float subpixel = smoothstep(.14, .95, abs(m - mean) / contrast);
    float weight = uEdge * max(coverage, .32 * subpixel * subpixel);
    // A fractional pixel of HDR emission can otherwise close up the gaps
    // between bright particles after tone mapping.
    weight *= clamp(1. + (m-a) / (m+a+.07) * (1.-weight), .25, 1.48);
    return texture2D(tDiffuse, vUv + across * weight).rgb;
  }

  vec2 motionPixels(float depth) {
    vec4 view = uInvProjection * vec4(vUv * 2. - 1., depth * 2. - 1., 1.);
    if (uBurstMotion) {
      vec3 pos = view.xyz / view.w;
      float nearest = 6.25;
      vec3 shift = vec3(0.);
      for (int i = 0; i < 3; i++) {
        vec3 v = pos - uCenters[i];
        float d = dot(v, v);
        if (d < nearest) {
          nearest = d;
          shift = uShifts[i];
        }
      }
      view.xyz += view.w * shift * (1. - smoothstep(2.25, 6.25, nearest));
    }
    vec4 prev = uViewToPrevious * view;
    if (prev.w <= .001) return vec2(0.);
    return (.5 * prev.xy / prev.w + .5 - vUv) / uTexel;
  }

  // Reject taps across a depth break. The stars behind a planet should
  // never draw a bright fringe over its dark limb.
  vec4 shutterSample(vec2 uv, float depth) {
    float d = texture2D(tDepth, uv).r;
    float w = 1. - smoothstep(.06, .30, abs(d - depth) / max(1. - depth, .00001));
    return vec4(texture2D(tDiffuse, uv).rgb, 1.) * w;
  }

  vec3 expose(vec3 color, float depth, vec3 source) {
    if (depth >= 1. || (uShutter <= 0. && uDispersion <= 0.)) return color;
    vec2 travel = motionPixels(depth);
    float pixels = length(travel);
    float span = min(pixels * uShutter, uTrailLimit);
    if (span > .35) {
      vec2 path = travel * (span / pixels) * uTexel;
      vec4 sum = vec4(color, 1.) * 1.65;
      sum += shutterSample(vUv - path * .19, depth);
      sum += shutterSample(vUv + path * .19, depth);
      sum += .74 * (shutterSample(vUv - path * .39, depth) + shutterSample(vUv + path * .39, depth));
      if (span > 4.) {
        sum += .48 * smoothstep(4., 6., span) * (shutterSample(vUv - path * .5, depth) + shutterSample(vUv + path * .5, depth));
      }
      color = mix(color, sum.rgb / sum.a, smoothstep(.35, 1.5, span));
    }
    // Confine the colour separation to the periphery of a fast shot.
    vec2 radius = vUv * 2. - 1.;
    float shift = uDispersion * smoothstep(.10, 1., dot(radius, radius));
    if (shift > .01) {
      vec2 offset = radius / max(1., length(radius)) * shift * uTexel;
      vec4 red = shutterSample(vUv + offset, depth);
      vec4 blue = shutterSample(vUv - offset, depth);
      // Shift only the colour difference, without adding a sharp duplicate
      // of a moving surface or an oversized halo from an HDR highlight.
      vec2 delta = .6 * (vec2(red.r, blue.b) - source.rb * vec2(red.a, blue.a));
      vec2 limit = color.rb * .16 + .002;
      color.rb = max(vec2(0.), color.rb + clamp(delta, -limit, limit));
    }
    return color;
  }

  void main() {
    float depth = texture2D(tDepth, vUv).r;
    vec3 source = texture2D(tDiffuse, vUv).rgb;
    gl_FragColor = vec4(expose(resolveEdge(source, depth), depth, source), 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export default class LensPass extends ShaderPass {
  constructor() {
    super({
      name: 'CYR3S lens',
      uniforms: {
        tDiffuse: { value: null },
        tDepth: { value: null },
        uTexel: { value: new THREE.Vector2() },
        uEdge: { value: Config.optics.edgeSmoothing },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0., 1.);
        }
      `,
      fragmentShader,
    })
    this.motion = new LensMotion()
    Object.assign(this.uniforms, this.motion.uniforms)
    this.material.depthTest = this.material.depthWrite = false
  }

  setSize(width, height) {
    this.motion.reset()
    this.uniforms.uTexel.value.set(1 / Math.max(1, Math.floor(width)), 1 / Math.max(1, Math.floor(height)))
  }
}
