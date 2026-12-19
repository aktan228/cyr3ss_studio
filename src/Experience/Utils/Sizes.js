import EventEmitter from './EventEmitter.js'
import { Config } from '../Config.js'

export default class Sizes extends EventEmitter {
  constructor() {
    super()

    this.width = window.innerWidth
    this.height = window.innerHeight
    this.pixelRatio = Math.min(window.devicePixelRatio, Config.performance.maxPixelRatio)

    this.onResize = () => {
      this.width = Math.max(window.innerWidth, 1)
      this.height = Math.max(window.innerHeight, 1)
      this.pixelRatio = Math.min(window.devicePixelRatio, Config.performance.maxPixelRatio)

      this.trigger('resize')
    }
    window.addEventListener('resize', this.onResize)
  }

  destroy() {
    window.removeEventListener('resize', this.onResize)
    this.off('resize')
  }
}
