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
    if (this.intro?.active || (this.ready && this.navigation.progress === 0)) this.intro.fitCamera()
    else if (this.ready) this.navigation.resize()
    if (this.postProcessing) {
      this.postProcessing.resize()
    }
  }

  update() {
    if (!this.ready && !this.intro.active) return
    this.intro.update()
    this.navigation.update()
    if (!this.intro.active && !this.navigation.transitioning && !this.navigation.portal.active) this.camera.update()
    this.navigation.applyBurstCamera()
    this.world.update()
    this.asteroidHologram.update()

    // Render through Post-Processing (Bloom + ACES Tone Mapping)
    if (this.postProcessing) {
      this.postProcessing.update()
    } else {
      this.renderer.update()
    }
    this.navigation.restoreBurstCamera()
  }
}

