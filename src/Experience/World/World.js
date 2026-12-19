import Experience from '../Experience.js'
import Environment from './Environment.js'
import Stars from './Stars.js'
import Nebula from './Nebula.js'
import PlanetCore from './PlanetCore.js'
import MilkyWay from './MilkyWay.js'
import DistantGalaxy from './DistantGalaxy.js'
import InstagramHologram from './InstagramHologram.js'
import AsteroidFlybys from './AsteroidFlybys.js'
import PassingStars from './PassingStars.js'
import TransitDebris from './TransitDebris.js'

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
    this.instagram = new InstagramHologram(this.experience)
    this.asteroidFlybys = new AsteroidFlybys(this.experience)
    this.passingStars = new PassingStars(this.experience)
    this.debris = new TransitDebris(this.experience)
  }

  update() {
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
    this.asteroidFlybys.update()
    this.passingStars.update()
    this.debris.update()
  }

  destroy() {
    this.instagram.destroy()
    this.asteroidFlybys.destroy()
    this.passingStars.destroy()
    this.debris.destroy()
    this.planetCore.destroy()
    this.stars.dispose()
    this.nebula.dispose()
    this.milkyWay.dispose()
    this.distantGalaxy.dispose()
  }
}
