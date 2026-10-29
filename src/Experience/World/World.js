import Experience from '../Experience.js'
import Environment from './Environment.js'
import Stars from './Stars.js'
import Nebula from './Nebula.js'
import PlanetCore from './PlanetCore.js'
import MilkyWay from './MilkyWay.js'
import DistantGalaxy from './DistantGalaxy.js'
import IceAsteroid from './IceAsteroid.js'
import InstagramHologram from './InstagramHologram.js'
import ShipFlybys from './ShipFlybys.js'
import PassingStars from './PassingStars.js'

export default class World {
  constructor() {
    this.experience = new Experience()
    this.scene = this.experience.scene

    // Setup Lighting & Environment
    this.environment = new Environment()

    // Volumetric Cosmic Starfield
    this.stars = new Stars()
    this.nebula = new Nebula()
    this.milkyWay = new MilkyWay(this.experience, this.nebula.uniforms.uReveal)
    this.distantGalaxy = new DistantGalaxy(this.experience, this.nebula.uniforms.uReveal)

    // Detailed Alien Monolith / Planet Core
    this.planetCore = new PlanetCore()
    this.iceAsteroid = new IceAsteroid(this.experience)
    this.instagram = new InstagramHologram(this.experience)
    this.shipFlybys = new ShipFlybys(this.experience)
    this.passingStars = new PassingStars(this.experience)
  }

  update() {
    this.iceAsteroid.update()
    this.instagram.update()
    this.nebula.update()
    this.milkyWay.update()
    this.distantGalaxy.update()
    if (this.stars) {
      this.stars.update()
    }
    if (this.planetCore) {
      this.planetCore.update()
    }
    this.shipFlybys.update()
    this.passingStars.update()
  }
}
