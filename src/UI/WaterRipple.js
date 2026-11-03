import * as THREE from 'three'

// Reference: cortiz2894/mouse-effects, water-distortion/ripple-effect.tsx.
// The same second-order height-field approach, adapted to the existing vanilla
// Three.js app: bounded resolution, aspect-correct strokes and a shared clock.
const vertexShader = `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }
`
const simulationShader = `
  varying vec2 vUv;
  uniform sampler2D uCurrent, uPrevious;
  uniform vec2 uTexel, uMouse, uLast;
  uniform float uAspect, uImpulse;
  void main() {
    float h = texture2D(uCurrent, vUv).r;
    float old = texture2D(uPrevious, vUv).r;
    float sum = texture2D(uCurrent, vUv + vec2(uTexel.x, 0.)).r
      + texture2D(uCurrent, vUv - vec2(uTexel.x, 0.)).r
      + texture2D(uCurrent, vUv + vec2(0., uTexel.y)).r
      + texture2D(uCurrent, vUv - vec2(0., uTexel.y)).r;
    float wave = (h * .04 + (sum * .5 - old) * .96) * .978;
    vec2 scale = vec2(uAspect, 1.);
    vec2 path = (uMouse - uLast) * scale;
    vec2 offset = (vUv - uLast) * scale;
    float along = clamp(dot(offset, path) / max(dot(path, path), .000001), 0., 1.);
    float distanceToStroke = length(offset - path * along);
    float stroke = 1. - smoothstep(0., .045, distanceToStroke);
    wave += stroke * stroke * uImpulse;
    float border = smoothstep(0., .025, min(min(vUv.x, 1.-vUv.x), min(vUv.y, 1.-vUv.y)));
    gl_FragColor = vec4(clamp(wave * border, -2., 2.), 0., 0., 1.);
  }
`
const surfaceShader = `
  varying vec2 vUv;
  uniform sampler2D uImage, uHeight;
  uniform vec2 uTexel, uCover;
  void main() {
    vec2 slope = vec2(
      texture2D(uHeight, vUv - vec2(uTexel.x, 0.)).r - texture2D(uHeight, vUv + vec2(uTexel.x, 0.)).r,
      texture2D(uHeight, vUv - vec2(0., uTexel.y)).r - texture2D(uHeight, vUv + vec2(0., uTexel.y)).r);
    vec3 normal = normalize(vec3(slope * 18., 1.));
    vec2 uv = (vUv - .5) * uCover + .5 + normal.xy * .055;
    float split = length(normal.xy) * .004;
    vec3 color = vec3(texture2D(uImage, uv + vec2(split, 0.)).r,
      texture2D(uImage, uv).g, texture2D(uImage, uv - vec2(split, 0.)).b);
    float rippleMask = smoothstep(.008, .16, length(normal.xy));
    float shine = pow(max(dot(normal, normalize(vec3(.45,.65,1.))), 0.), 42.) * rippleMask;
    color = mix(color, color * vec3(.6,.85,1.25), .65);
    color += vec3(.35,.7,1.) * shine * .85;
    gl_FragColor = vec4(color, 1.);
    #include <colorspace_fragment>
  }
`

export default class WaterRipple {
  constructor(surface, canvas) {
    this.surface = surface
    this.canvas = canvas
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'low-power' })
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5))
    this.renderer.setClearColor(0, 0)
    this.geometry = new THREE.PlaneGeometry(2, 2)
    this.camera = new THREE.Camera()
    this.scene = new THREE.Scene()
    this.mouse = new THREE.Vector2(.5, .5)
    this.last = this.mouse.clone()
    this.entered = false
    this.pendingTap = false
    this.accumulator = 0
    this.current = 0
    this.alive = true
    this.targets = Array.from({ length: 3 }, () => new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
      depthBuffer: false, stencilBuffer: false,
    }))
    this.simulation = new THREE.ShaderMaterial({ vertexShader, fragmentShader: simulationShader, uniforms: {
      uCurrent: { value: null }, uPrevious: { value: null }, uTexel: { value: new THREE.Vector2() },
      uMouse: { value: this.mouse }, uLast: { value: this.last }, uAspect: { value: 1 }, uImpulse: { value: 0 },
    } })
    this.display = new THREE.ShaderMaterial({ vertexShader, fragmentShader: surfaceShader, uniforms: {
      uImage: { value: null }, uHeight: { value: null }, uTexel: { value: new THREE.Vector2() },
      uCover: { value: new THREE.Vector2(1, 1) },
    } })
    this.quad = new THREE.Mesh(this.geometry, this.simulation)
    this.quad.frustumCulled = false
    this.scene.add(this.quad)
    this.image = new THREE.TextureLoader().load('/textures/space/m81-hubble.webp', texture => {
      if (!this.alive) { texture.dispose(); return }
      this.loaded = true
      this.resize()
    }, undefined, () => { this.loaded = false })
    this.image.colorSpace = THREE.SRGBColorSpace
    this.display.uniforms.uImage.value = this.image
    this.onPointer = event => {
      if (event.target.closest('button')) return
      const r = this.surface.getBoundingClientRect()
      this.mouse.set((event.clientX - r.left) / r.width, 1 - (event.clientY - r.top) / r.height)
      if (!this.entered) this.last.copy(this.mouse)
      this.entered = true
      if (event.type === 'pointerdown') this.pendingTap = true
    }
    this.onLeave = () => { this.entered = false }
    surface.addEventListener('pointermove', this.onPointer, { passive: true })
    surface.addEventListener('pointerdown', this.onPointer, { passive: true })
    surface.addEventListener('pointerleave', this.onLeave)
    this.resize()
  }

  resize() {
    const { width, height } = this.surface.getBoundingClientRect()
    if (!width || !height) return
    this.renderer.setSize(width, height, false)
    const aspect = width / height
    const longest = Math.min(Math.max(width, height), 512)
    const h = Math.max(64, Math.round(aspect >= 1 ? longest / aspect : longest))
    const w = Math.max(64, Math.round(aspect >= 1 ? longest : longest * aspect))
    this.targets.forEach(target => target.setSize(w, h))
    this.simulation.uniforms.uTexel.value.set(1 / w, 1 / h)
    this.simulation.uniforms.uAspect.value = aspect
    this.display.uniforms.uTexel.value.set(1 / w, 1 / h)
    const imageAspect = this.image?.image ? this.image.image.width / this.image.image.height : 1
    this.display.uniforms.uCover.value.set(Math.min(aspect / imageAspect, 1), Math.min(imageAspect / aspect, 1))
    this.reset()
  }

  reset() {
    this.targets.forEach(target => { this.renderer.setRenderTarget(target); this.renderer.clear() })
    this.renderer.setRenderTarget(null)
    this.last.copy(this.mouse)
    this.entered = false
    this.pendingTap = false
    this.accumulator = 0
  }

  update(delta = 16.67) {
    if (!this.loaded) return
    // Fixed simulation rate keeps damping consistent on 30/60/120 Hz displays.
    this.accumulator += Math.min(delta, 50)
    while (this.accumulator >= 1000 / 60) {
      const next = (this.current + 1) % 3
      this.simulation.uniforms.uPrevious.value = this.targets[(this.current + 2) % 3].texture
      this.simulation.uniforms.uCurrent.value = this.targets[this.current].texture
      const speed = this.entered ? this.mouse.distanceTo(this.last) : 0
      this.simulation.uniforms.uImpulse.value = this.pendingTap ? .32 : Math.min(speed * 12, .45)
      this.quad.material = this.simulation
      this.renderer.setRenderTarget(this.targets[next])
      this.renderer.render(this.scene, this.camera)
      this.current = next
      this.last.copy(this.mouse)
      this.pendingTap = false
      this.accumulator -= 1000 / 60
    }
    this.display.uniforms.uHeight.value = this.targets[this.current].texture
    this.quad.material = this.display
    this.renderer.setRenderTarget(null)
    this.renderer.render(this.scene, this.camera)
  }

  destroy() {
    this.alive = false
    this.surface.removeEventListener('pointermove', this.onPointer)
    this.surface.removeEventListener('pointerdown', this.onPointer)
    this.surface.removeEventListener('pointerleave', this.onLeave)
    this.targets.forEach(target => target.dispose())
    this.geometry.dispose()
    this.simulation.dispose()
    this.display.dispose()
    this.image.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
  }
}
