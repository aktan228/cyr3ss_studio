import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import Experience from './Experience.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { HyperShiftShader, journeyEffects } from './HyperShift.js'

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

    this.instance = new EffectComposer(this.renderer)
    this.instance.addPass(this.renderPass)
    this.instance.addPass(this.bloomPass)
    this.hyperPass = new ShaderPass(HyperShiftShader)
    this.hyperPass.enabled = false
    this.hyperPass.uniforms.uAspect.value = this.sizes.width / this.sizes.height
    this.instance.addPass(this.hyperPass)
  }

  setJourney(progress, reduced) {
    const effects = journeyEffects(progress, reduced)
    this.hyperPass.uniforms.uWarp.value = effects.warp
    this.hyperPass.uniforms.uFlash.value = effects.flash
    this.hyperPass.uniforms.uTravel.value = progress
    this.hyperPass.enabled = effects.warp > 0 || effects.flash > 0
  }

  resize() {
    this.hyperPass.uniforms.uAspect.value = this.sizes.width / this.sizes.height
    this.instance.setSize(this.sizes.width, this.sizes.height)
    this.instance.setPixelRatio(this.sizes.pixelRatio)
    this.bloomPass.resolution.set(this.sizes.width, this.sizes.height)
  }

  update() {
    this.instance.render()
  }
}
