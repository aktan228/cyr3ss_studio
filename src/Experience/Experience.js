import * as THREE from 'three'
import Sizes from './Utils/Sizes.js'
import Time from './Utils/Time.js'
import Camera from './Camera.js'
import Renderer from './Renderer.js'
import PostProcessing from './PostProcessing.js'
import World from './World/World.js'
import SceneNavigation from './SceneNavigation.js'
import EclipseIntro from './World/EclipseIntro.js'
import AsteroidHologram from './AsteroidHologram.js'

let instance = null

export default class Experience {
  constructor(canvas, loadingManager) {
    // Singleton Enforcer
    if (instance) {
      return instance
    }
    instance = this

    // Global reference for debugging in devtools
    window.experience = this

    // DOM Canvas
    this.canvas = canvas
    this.loadingManager = loadingManager
    this.ready = false

    // Core Architecture Subsystems
    this.sizes = new Sizes()
    this.time = new Time()
    this.scene = new THREE.Scene()
    this.camera = new Camera()
    this.renderer = new Renderer()
    this.world = new World()
    this.postProcessing = new PostProcessing()
    this.intro = new EclipseIntro(this)
    this.navigation = new SceneNavigation(this)
    this.asteroidHologram = new AsteroidHologram(this)

    // Three rebuilds its GL state first. Resume with fresh simulation
    // targets and a fresh clock, preserving the navigation pose.
    this.events = new AbortController()
    const options = { signal: this.events.signal }
    canvas.addEventListener('webglcontextlost', event => {
      event.preventDefault()
      this.time.suspend(true)
      this.camera.endDrag(true)
      this.navigation.onTouchEnd()
      this.world.instagram.onBlur()
      this.releaseContextResources()
    }, options)
    canvas.addEventListener('webglcontextrestored', () => {
      const logo = this.world.instagram
      logo.physicsResetPending = true
      logo.physicsCooldown = 0
      if (logo.uniforms) {
        logo.uniforms.uOffset.value = logo.zeroTexture
        logo.uniforms.uParticleVelocity.value = logo.zeroTexture
      }
      this.resize()
      this.time.suspend(false)
    }, options)

    // Subscriptions
    this.sizes.on('resize', () => {
      this.resize()
    })

    this.time.on('tick', () => {
      this.update()
    })
  }

  releaseContextResources() {
    // Detach the old renderer's disposal hooks while GL is still lost.
    // Three recreates buffers from these same CPU objects on the next draw.
    const resources = new Set()
    this.scene.traverse(node => {
      if (node.isInstancedMesh) resources.add(node)
      if (node.geometry) resources.add(node.geometry)
      if (!node.material) return
      for (const material of [node.material].flat()) {
        if (resources.has(material)) continue
        resources.add(material)
        for (const value of Object.values(material)) if (value?.isTexture) resources.add(value)
        for (const uniform of Object.values(material.uniforms ?? {})) {
          if (uniform.value?.isTexture && !uniform.value.isRenderTargetTexture) resources.add(uniform.value)
        }
      }
    })
    // These uniforms are injected via onBeforeCompile on standard materials.
    const core = this.world.planetCore
    if (core.rift) resources.add(core.rift.motionTexture)
    if (core.field) resources.add(core.field)
    if (core.engraving) resources.add(core.engraving.uniforms.uEngravingField.value)
    for (const resource of resources) resource.dispose()
    const logo = this.world.instagram
    logo.gpu?.dispose()
    logo.offset?.material.dispose()
    logo.velocity?.material.dispose()
    logo.linkTexture?.dispose()
    logo.restTexture?.dispose()
    logo.zeroTexture?.dispose()
    this.postProcessing.releaseBuffers()
  }

  resize() {
    this.camera.resize()
    this.world.environment.alignToGalaxy()
    this.renderer.resize()
    if (this.intro?.active || (this.ready && !this.navigation.route)) this.intro.fitCamera()
    else if (this.ready) this.navigation.resize()
    if (this.postProcessing) {
      this.postProcessing.resize()
    }
  }

  update() {
    // EclipseIntro owns the renderer during GPU warm-up. Do not render the
    // half-loaded scene between warm-up passes, or advance its simulation.
    if (!this.ready && !this.intro.active) return
    this.intro.update()
    this.navigation.update()
    if (!this.intro.active && !this.navigation.transitioning) this.camera.update()
    this.camera.applyViewOffset()
    this.navigation.applyBurstCamera()
    this.postProcessing?.adaptQuality()
    this.world.update()
    this.asteroidHologram.update()

    // Render through Post-Processing (Bloom + ACES Tone Mapping)
    if (this.postProcessing) {
      this.postProcessing.update()
    } else {
      this.renderer.update()
    }
    this.navigation.restoreBurstCamera()
    this.camera.restoreView()
  }

  destroy() {
    if (this !== instance) return
    this.events.abort()
    this.time.destroy()
    this.sizes.destroy()
    this.explorePanel?.destroy()
    this.contactPanel?.destroy()
    this.asteroidHologram.destroy()
    this.navigation.destroy()
    this.camera.destroy()
    this.intro.destroy()
    this.world.destroy()
    this.postProcessing.destroy()
    this.renderer.instance.dispose()
    this.scene.clear()
    if (window.experience === this) delete window.experience
    instance = null
  }
}

