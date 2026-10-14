import Experience from '../Experience.js'
import Environment from './Environment.js'
import Stars from './Stars.js'
import Nebula from './Nebula.js'
import PlanetCore from './PlanetCore.js'
import ProjectPlanet from './ProjectPlanet.js'

export default class World {
  constructor() {
    this.experience = new Experience()
    this.scene = this.experience.scene

    // Setup Lighting & Environment
    this.environment = new Environment()

    // Volumetric Cosmic Starfield
    this.stars = new Stars()
    this.nebula = new Nebula()

    // Detailed Alien Monolith / Planet Core
    this.planetCore = new PlanetCore()
    this.projectPlanet = new ProjectPlanet()
    this.scene.add(this.projectPlanet.group)
  }

  update() {
    this.nebula.update()
    this.projectPlanet.update(this.experience.time.delta, this.planetCore.motionPreference.matches)
    if (this.stars) {
      this.stars.update()
    }
    if (this.planetCore) {
      this.planetCore.update()
    }
  }
}
