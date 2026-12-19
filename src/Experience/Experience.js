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

    // Subscriptions
    this.sizes.on('resize', () => {
      this.resize()
    })

    this.time.on('tick', () => {
      this.update()
    })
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

