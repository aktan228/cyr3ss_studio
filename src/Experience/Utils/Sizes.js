import EventEmitter from './EventEmitter.js'
import { Config } from '../Config.js'

export default class Sizes extends EventEmitter {
  constructor() {
    super()

    this.width = window.innerWidth
    this.height = window.innerHeight
    this.pixelRatio = Math.min(window.devicePixelRatio, Config.performance.maxPixelRatio)

    window.addEventListener('resize', () => {
      this.width = window.innerWidth
      this.height = window.innerHeight
      this.pixelRatio = Math.min(window.devicePixelRatio, Config.performance.maxPixelRatio)

      this.trigger('resize')
    })
  }
}
