import * as THREE from 'three'
import Experience from './Experience.js'
import { Config } from './Config.js'

export default class Renderer {
  constructor() {
    this.experience = new Experience()
    this.canvas = this.experience.canvas
    this.sizes = this.experience.sizes
    this.scene = this.experience.scene
    this.camera = this.experience.camera

    this.setInstance()
  }

  setInstance() {
    this.instance = new THREE.WebGLRenderer({
      canvas: this.canvas,
      // The canvas only receives a fullscreen triangle. LensPass resolves
      // the real scene edges from the composer's colour and depth textures.
      antialias: false,
      powerPreference: 'high-performance',
      alpha: false,
    })

    this.instance.setClearColor(Config.colors.bg, 1)
    this.resize()

    // Cinematic Color Grading Pipeline
    this.instance.toneMapping = THREE.ACESFilmicToneMapping
    this.instance.toneMappingExposure = 1.15
    this.instance.outputColorSpace = THREE.SRGBColorSpace
  }

  resize() {
    this.instance.setDrawingBufferSize(this.sizes.width, this.sizes.height, this.sizes.pixelRatio)
  }

  update() {
    this.instance.render(this.scene, this.camera.instance)
  }
}
