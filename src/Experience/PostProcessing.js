import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import Experience from './Experience.js'
import WaterRipple from '../UI/WaterRipple.js'

export default class PostProcessing {
  constructor() {
    this.experience = new Experience()
    this.sizes = this.experience.sizes
    this.scene = this.experience.scene
    this.camera = this.experience.camera
    this.renderer = this.experience.renderer.instance

    this.setInstance()
  }

  setInstance() {
    this.renderPass = new RenderPass(this.scene, this.camera.instance)

    // Sleek, refined Awwwards-style Bloom (no blinding overexposure)
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(this.sizes.width, this.sizes.height),
      0.45,  // strength: soft luxury glow instead of nuclear blast
      0.4,   // radius
      0.82   // threshold: only bright highlights glow
    )

    this.outputPass = new OutputPass()

    this.instance = new EffectComposer(this.renderer)
    this.instance.addPass(this.renderPass)
    this.instance.addPass(this.bloomPass)
    this.instance.addPass(this.outputPass)
    this.pixelRatio = this.renderer.getPixelRatio()
    this.bloomScale = 1
    this.sampleCount = this.sampleDuration = this.fastWindows = 0
  }

  resize() {
    this.instance.setSize(this.sizes.width, this.sizes.height)
    if (this.pixelRatio !== this.sizes.pixelRatio) {
      this.pixelRatio = this.sizes.pixelRatio
      this.instance.setPixelRatio(this.pixelRatio)
    }
    this.bloomPass.resolution.set(this.sizes.width, this.sizes.height)
    if (this.bloomScale < 1) this.setBloomScale(this.bloomScale)
  }

  setBloomScale(scale) {
    const { width, height, pixelRatio } = this.sizes
    this.bloomScale = scale
    this.bloomPass.setSize(Math.round(width * pixelRatio * scale), Math.round(height * pixelRatio * scale))
    this.sampleCount = this.sampleDuration = this.fastWindows = 0
  }

  adaptBloom() {
    // Resize only the glow buffers, between shots. Keep stars, lettering,
    // material detail and the canvas at their original resolution.
    const { ready, navigation, contactPanel, explorePanel, time, camera } = this.experience
    if (!ready || contactPanel?.isOpen || explorePanel?.isOpen || document.hidden) return
    this.sampleDuration += time.delta
    this.sampleCount++
    if (this.sampleCount < 90 || navigation.transitioning || camera.isDragging) return
    const mean = this.sampleDuration / this.sampleCount
    this.sampleCount = this.sampleDuration = 0
    this.fastWindows = mean < 17.6 ? this.fastWindows + 1 : 0
    if (mean > 23 && this.bloomScale > .7) this.setBloomScale(.7)
    else if (this.fastWindows >= 5 && this.bloomScale < 1) this.setBloomScale(1)
  }

  warmExploreWater() {
    if (!this.renderer.extensions.has('EXT_color_buffer_float')) return
    if (!this.water) {
      this.water = new WaterRipple()
      const outputIndex = this.instance.passes.indexOf(this.outputPass)
      this.instance.insertPass(this.water, outputIndex >= 0 ? outputIndex : this.instance.passes.length)
      this.water.warm(this.renderer)
    }
  }

  startExploreWater(surface) {
    this.warmExploreWater()
    if (!this.water) return () => {}
    this.water.fadingOut = false
    const events = new AbortController()
    const options = { signal: events.signal, passive: true }
    surface.addEventListener('pointermove', event => {
      this.water.setPointer(event, surface.getBoundingClientRect())
    }, options)
    surface.addEventListener('pointerleave', () => { this.water.pointing = false }, options)
    const stop = () => this.water.stop()
    document.addEventListener('visibilitychange', stop, options)
    return (immediate = false, duration = 0.32) => {
      events.abort()
      if (immediate) this.water.stop()
      else this.water.fadeOut(duration)
    }
  }

  update() {
    this.adaptBloom()
    this.instance.render()
  }

  destroy() {
    for (const pass of this.instance.passes) pass.dispose?.()
    this.instance.dispose()
  }
}
