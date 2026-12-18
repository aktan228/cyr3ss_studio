import * as THREE from 'three'
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js'

// Water Ripple Distortion by cortiz2894/mouse-effects, adapted to the live scene.
const vertexShader = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0., 1.);
  }
`

const simulationShader = `
  varying vec2 vUv;
  uniform sampler2D uCurrent, uPrevious;
  uniform vec2 uTexel, uMouse, uLast;
  uniform float uImpulse;
  const float radius = .031;
  void main() {
    float current = texture2D(uCurrent, vUv).r;
    float previous = texture2D(uPrevious, vUv).r;
    float neighbors = texture2D(uCurrent, vUv - vec2(uTexel.x, 0.)).r
      + texture2D(uCurrent, vUv + vec2(uTexel.x, 0.)).r
      + texture2D(uCurrent, vUv - vec2(0., uTexel.y)).r
      + texture2D(uCurrent, vUv + vec2(0., uTexel.y)).r;
    float wave = mix(current, neighbors * .5 - previous, .96) * .955;
    if (uImpulse > 0.) {
      float ripple = 1. - smoothstep(0., radius, distance(vUv, uMouse));
      for (int i = 0; i < 8; i++) {
        vec2 point = mix(uLast, uMouse, float(i) / 8.);
        ripple = max(ripple, 1. - smoothstep(0., radius * .7, distance(vUv, point)));
      }
      wave += ripple * ripple * uImpulse;
    }
    float border = smoothstep(0., .02, min(min(vUv.x, 1.-vUv.x), min(vUv.y, 1.-vUv.y)));
    gl_FragColor = vec4(wave * border, 0., 0., 1.);
  }
`

const surfaceShader = `
  varying vec2 vUv;
  uniform sampler2D uImage, uHeight;
  uniform vec2 uTexel;
  uniform float uStrength;
  void main() {
    vec2 slope = vec2(
      texture2D(uHeight, vUv - vec2(uTexel.x, 0.)).r - texture2D(uHeight, vUv + vec2(uTexel.x, 0.)).r,
      texture2D(uHeight, vUv - vec2(0., uTexel.y)).r - texture2D(uHeight, vUv + vec2(0., uTexel.y)).r);
    vec3 normal = normalize(vec3(slope * 50. * uStrength, 1.));
    vec2 uv = clamp(vUv + normal.xy * .045 * uStrength, 0., 1.);
    float split = (abs(normal.x) + abs(normal.y)) * .009 * uStrength;
    vec3 color = vec3(texture2D(uImage, uv + vec2(split, 0.)).r,
      texture2D(uImage, uv).g, texture2D(uImage, uv - vec2(split, 0.)).b);
    float ripple = smoothstep(.01, .1, length(normal.xy)) * uStrength;
    vec3 halfDir = normalize(normalize(vec3(.5, .5, 1.)) + vec3(0., 0., 1.));
    float highlight = pow(max(dot(normal, halfDir), 0.), 32.);
    float fresnel = pow(1. - normal.z, 2.);
    gl_FragColor = vec4(color + vec3((highlight + fresnel * .1) * ripple * .8), 1.);
  }
`

export default class WaterRipple extends Pass {
  constructor() {
    super()
    this.enabled = false
    this.clearPending = true
    this.current = 0
    this.accumulator = 0
    this.strength = 0
    this.fadingOut = false
    this.fadeStart = 0
    this.fadeDuration = 320
    this.fadeFrom = 0
    this.remaining = 0
    this.mouse = new THREE.Vector2()
    this.last = new THREE.Vector2()
    this.clearColor = new THREE.Color()
    this.targets = Array.from({ length: 3 }, () => new THREE.WebGLRenderTarget(256, 256, {
      type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
      depthBuffer: false, stencilBuffer: false,
    }))
    const texel = { value: new THREE.Vector2(1 / 256, 1 / 256) }
    this.simulation = new THREE.ShaderMaterial({
      vertexShader, fragmentShader: simulationShader, depthTest: false, depthWrite: false,
      uniforms: {
        uCurrent: { value: null }, uPrevious: { value: null }, uTexel: texel,
        uMouse: { value: this.mouse }, uLast: { value: this.last }, uImpulse: { value: 0 },
      },
    })
    this.display = new THREE.ShaderMaterial({
      vertexShader, fragmentShader: surfaceShader, depthTest: false, depthWrite: false,
      uniforms: { uImage: { value: null }, uHeight: { value: null }, uTexel: texel, uStrength: { value: 0 } },
    })
    this.quad = new FullScreenQuad(this.simulation)
  }

  warm(renderer) {
    if (!this.clearPending) return
    const prevTarget = renderer.getRenderTarget()
    const alpha = renderer.getClearAlpha()
    renderer.getClearColor(this.clearColor)
    renderer.setClearColor(0, 0)
    for (const target of this.targets) {
      renderer.setRenderTarget(target)
      renderer.clear(true, false, false)
    }
    this.simulation.uniforms.uPrevious.value = this.targets[0].texture
    this.simulation.uniforms.uCurrent.value = this.targets[1].texture
    this.simulation.uniforms.uImpulse.value = 0
    this.quad.material = this.simulation
    renderer.setRenderTarget(this.targets[2])
    this.quad.render(renderer)

    this.display.uniforms.uImage.value = this.targets[0].texture
    this.display.uniforms.uHeight.value = this.targets[2].texture
    this.display.uniforms.uStrength.value = 0
    this.quad.material = this.display
    renderer.setRenderTarget(this.targets[1])
    this.quad.render(renderer)

    for (const target of [this.targets[1], this.targets[2]]) {
      renderer.setRenderTarget(target)
      renderer.clear(true, false, false)
    }
    renderer.setRenderTarget(prevTarget)
    renderer.setClearColor(this.clearColor, alpha)
    this.clearPending = false
  }

  setPointer(event, bounds) {
    if (this.fadingOut || event.pointerType === 'touch' || event.buttons || !bounds.width || !bounds.height) return
    this.mouse.set((event.clientX - bounds.left) / bounds.width, 1 - (event.clientY - bounds.top) / bounds.height)
    if (!this.pointing) this.last.copy(this.mouse)
    this.pointing = true
    this.remaining = 2.4
    this.enabled = true
  }

  fadeOut(duration = 0.32) {
    this.pointing = false
    if (!this.enabled) return
    if (!this.fadingOut) {
      this.fadingOut = true
      this.fadeStart = performance.now()
      this.fadeDuration = Math.max(duration * 1000, 50)
      this.fadeFrom = this.strength
    }
  }

  stop() {
    this.enabled = false
    this.pointing = false
    this.fadingOut = false
    this.fadeFrom = 0
    this.fadeStart = 0
    this.strength = 0
    this.remaining = 0
    this.display.uniforms.uStrength.value = 0
    this.clearPending = true
    this.accumulator = 0
  }

  render(renderer, writeBuffer, readBuffer, delta) {
    if (this.clearPending) {
      const alpha = renderer.getClearAlpha()
      renderer.getClearColor(this.clearColor)
      renderer.setClearColor(0, 0)
      for (const target of this.targets) {
        renderer.setRenderTarget(target)
        renderer.clear(true, false, false)
      }
      renderer.setClearColor(this.clearColor, alpha)
      this.clearPending = false
    }

    const dt = Math.min(delta, .05)
    this.accumulator += dt
    this.quad.material = this.simulation
    while (this.accumulator >= 1 / 60) {
      const next = (this.current + 1) % 3
      this.simulation.uniforms.uPrevious.value = this.targets[(this.current + 2) % 3].texture
      this.simulation.uniforms.uCurrent.value = this.targets[this.current].texture
      this.simulation.uniforms.uImpulse.value = (this.pointing && !this.fadingOut) ? .85 * Math.min(this.mouse.distanceTo(this.last) * 10, 1) : 0
      renderer.setRenderTarget(this.targets[next])
      this.quad.render(renderer)
      this.current = next
      this.last.copy(this.mouse)
      this.accumulator -= 1 / 60
    }

    if (this.fadingOut) {
      const elapsed = performance.now() - this.fadeStart
      const p = THREE.MathUtils.clamp(elapsed / this.fadeDuration, 0, 1)
      const eased = 1 - Math.pow(1 - p, 3)
      this.strength = this.fadeFrom * (1 - eased)
      this.display.uniforms.uStrength.value = this.strength
    } else {
      this.remaining -= dt
      this.strength = Math.min(1, this.strength + dt * 5)
      if (this.remaining < 0.55) {
        this.strength = Math.min(this.strength, Math.max(0, this.remaining / 0.55))
      }
      const s = this.strength
      this.display.uniforms.uStrength.value = s * s * (3 - 2 * s)
    }

    this.display.uniforms.uImage.value = readBuffer.texture
    this.display.uniforms.uHeight.value = this.targets[this.current].texture
    this.quad.material = this.display
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer)
    this.quad.render(renderer)
    if ((this.fadingOut && (performance.now() - this.fadeStart >= this.fadeDuration || this.strength <= 0.001)) || (!this.fadingOut && this.remaining <= 0)) this.stop()
  }
}
