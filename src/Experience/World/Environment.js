import * as THREE from 'three'
import Experience from '../Experience.js'
import { Config } from '../Config.js'

export default class Environment {
  constructor() {
    this.experience = new Experience()
    this.scene = this.experience.scene

    this.setLights()
  }

  setLights() {
    // Ambient deep space fill
    this.ambientLight = new THREE.AmbientLight(0x0a101d, 1.2)
    this.scene.add(this.ambientLight)

    // Key directional light (distant celestial star)
    this.keyLight = new THREE.DirectionalLight(0xffffff, 2.5)
    this.keyLight.position.set(5, 5, 5)
    this.scene.add(this.keyLight)

    // CYR3S Blue Rim Light (contrasting cinematic edge glow)
    this.rimLight = new THREE.DirectionalLight(Config.colors.cyr3sBlue, 3.0)
    this.rimLight.position.set(-6, -3, -4)
    this.scene.add(this.rimLight)
  }
}
