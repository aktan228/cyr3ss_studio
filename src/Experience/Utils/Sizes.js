import EventEmitter from './EventEmitter.js'
import { Config } from '../Config.js'

export default class Sizes extends EventEmitter {
  constructor() {
    super()

    this.width = window.innerWidth
    this.height = window.innerHeight
    this.pixelRatio = Math.min(window.devicePixelRatio, Config.performance.maxPixelRatio)

    this.onResize = () => {
      if (this.pendingResize != null) return
      this.pendingResize = window.requestAnimationFrame(() => {
        this.pendingResize = null
        const width = Math.max(window.innerWidth, 1)
        const height = Math.max(window.innerHeight, 1)
        const pixelRatio = Math.min(window.devicePixelRatio, Config.performance.maxPixelRatio)
        if (width === this.width && height === this.height && pixelRatio === this.pixelRatio) return
        this.width = width
        this.height = height
        this.pixelRatio = pixelRatio
        this.trigger('resize')
      })
    }
    window.addEventListener('resize', this.onResize)
  }

  destroy() {
    window.removeEventListener('resize', this.onResize)
    if (this.pendingResize != null) window.cancelAnimationFrame(this.pendingResize)
    this.off('resize')
  }
}
