import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import LensPass from './LensPass.js'
import { VISIT_STOPS } from './JourneyPath.js'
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

    this.outputPass = new LensPass()

    this.instance = new EffectComposer(this.renderer)
    // Feed the composer actual, integral drawing-buffer dimensions. With
    // fractional DPR it otherwise keeps a fractional viewport/depth size.
    this.instance.setPixelRatio(1)
    this.syncBufferSize()
    // Keep scene depth on a single target. The optional ripple only needs
    // a colour buffer, and the last pass always writes directly to screen.
    const sceneTarget = this.instance.readBuffer
    sceneTarget.depthTexture = new THREE.DepthTexture(sceneTarget.width, sceneTarget.height)
    this.instance.writeBuffer.depthBuffer = false
    this.outputPass.uniforms.tDepth.value = sceneTarget.depthTexture
    this.instance.addPass(this.renderPass)
    this.instance.addPass(this.bloomPass)
    this.instance.addPass(this.outputPass)
    this.bloomScale = 1
    this.level = 0
    this.recoveryWindows = 6
    this.windowsSinceUpgrade = Infinity
    this.resetSamples()
  }

  resetSamples() {
    this.slowWindows = this.fastWindows = 0
    this.sampleCount = this.sampleDuration = this.longFrames = 0
  }

  syncBufferSize() {
    const { width, height } = this.renderer.domElement
    this.instance.setSize(width, height)
    this.bloomPass.resolution.set(width, height)
  }

  resize() {
    this.resetSamples()
    this.syncBufferSize()
    if (this.bloomScale < 1) this.setBloomScale(this.bloomScale)
  }

  setBloomScale(scale) {
    const { width, height } = this.renderer.domElement
    this.bloomScale = scale
    this.bloomPass.setSize(Math.round(width * scale), Math.round(height * scale))
    this.resetSamples()
  }

  adaptQuality() {
    const { ready, navigation, contactPanel, explorePanel, time, camera, world } = this.experience
    if (!ready || contactPanel?.isOpen || explorePanel?.isOpen || document.hidden || this.water?.enabled) return
    if (!(time.delta > 0)) return
    this.sampleDuration += Math.min(64, time.delta)
    if (time.delta > 25) this.longFrames++
    this.sampleCount++
    // Include the cost of travel. Only allocate buffers at a settled stop,
    // never while scrubbing, inspecting a paused shot or turning the logo.
    if (this.sampleCount < 90 || navigation.transitioning || navigation.portal?.active || navigation.touch ||
      !VISIT_STOPS.includes(navigation.progress) ||
      camera.isDragging || world.instagram.drag || world.instagram.physicsCooldown > 0 ||
      (world.instagram.group?.visible && world.instagram.shapeUniforms?.uShape.value !== world.instagram.shapeTarget)) return
    const mean = this.sampleDuration / this.sampleCount
    // Catch repeated stalls even when fast frames hide them in the mean.
    const stalls = this.longFrames / this.sampleCount
    this.sampleCount = this.sampleDuration = this.longFrames = 0
    this.slowWindows = mean > 22 || stalls > .12 ? this.slowWindows + 1 : 0
    this.fastWindows = mean < 17.6 && stalls < .03 ? this.fastWindows + 1 : 0
    this.windowsSinceUpgrade++
    const next = this.slowWindows >= 2 ? Math.min(2, this.level + 1)
      : this.fastWindows >= this.recoveryWindows ? Math.max(0, this.level - 1) : this.level
    if (next === this.level) return
    // Back off if restoring detail immediately dropped the frame rate.
    if (next < this.level) this.windowsSinceUpgrade = 0
    else if (this.windowsSinceUpgrade <= 4) {
      this.recoveryWindows = Math.min(48, this.recoveryWindows * 2)
      this.windowsSinceUpgrade = Infinity
    } else this.recoveryWindows = 6
    this.level = next
    this.slowWindows = 0
    const low = next === 2
    const sizes = this.sizes
    sizes.renderScale = low ? .8 : 1
    const ratio = sizes.scaledRatio()
    if (ratio !== sizes.pixelRatio) {
      sizes.pixelRatio = ratio
      this.renderer.setPixelRatio(ratio)
      this.syncBufferSize()
    }
    this.setBloomScale(low ? .56 : next ? .75 : 1)
    const density = low ? .62 : next ? .84 : 1
    world.planetCore.setQuality(density)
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
    const ripple = this.water?.enabled === true
    const blur = this.outputPass.motion.update(this.experience, this.level, ripple)
    this.experience.world.nebula.uniforms.uAtmosphereBlur.value = blur
    // RenderPass and bloom stay in place. Balance WaterRipple's swap so
    // the next frame always starts on the target with scene depth.
    this.outputPass.needsSwap = ripple
    this.instance.render()
  }

  destroy() {
    this.releaseBuffers()
  }

  releaseBuffers() {
    this.outputPass.motion.reset()
    if (this.water) {
      for (const target of this.water.targets) target.dispose()
      this.water.simulation.dispose()
      this.water.display.dispose()
      this.water.quad.dispose()
      this.water.clearPending = true
    }
    // Three r170 omits the high-pass shader from UnrealBloomPass.dispose().
    this.bloomPass.materialHighPassFilter.dispose()
    for (const pass of this.instance.passes) pass.dispose?.()
    this.instance.dispose()
  }
}
