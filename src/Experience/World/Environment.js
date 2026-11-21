import * as THREE from 'three'
import Experience from '../Experience.js'
import { Config } from '../Config.js'
import { setHomeCornerPosition } from './GalaxyPlacement.js'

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

    // Broad neutral fill lifts the unlit hemisphere without flattening relief.
    this.fillLight = new THREE.HemisphereLight(0xdde2eb, 0x69717e, 1.15)
    this.fillLight.position.set(0, 3, 0)
    this.scene.add(this.fillLight)

    // Main light arrives from the large galaxy in world space.
    this.keyLight = new THREE.DirectionalLight(0xffffff, 3.2)
    this.alignToGalaxy()
    this.scene.add(this.keyLight)

    // CYR3S Blue Rim Light (contrasting cinematic edge glow)
    this.rimLight = new THREE.DirectionalLight(Config.colors.cyr3sBlue, 1.1)
    this.rimLight.position.set(-6, -3, -4)
    this.scene.add(this.rimLight)

    // Keep the light layout stable across intro → HOME. Removing a light
    // changes NUM_DIR_LIGHTS and compiles new material programs on arrival.
    this.introLight = new THREE.DirectionalLight(0xb4d7ff, 0)
    this.scene.add(this.introLight)
  }

  alignToGalaxy() {
    const { width, height } = this.experience.sizes
    setHomeCornerPosition(this.keyLight.position, width, height, this.experience.camera.homeQuaternion)
  }
}
