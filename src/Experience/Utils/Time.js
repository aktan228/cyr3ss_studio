import EventEmitter from './EventEmitter.js'

export default class Time extends EventEmitter {
  constructor() {
    super()

    this.start = performance.now()
    this.current = this.start
    this.elapsed = 0
    this.delta = 16

    this.tick = this.tick.bind(this)
    this.onVisibility = () => {
      window.cancelAnimationFrame(this.frame)
      this.current = performance.now()
      if (!this.paused && !document.hidden) this.frame = window.requestAnimationFrame(this.tick)
    }
    document.addEventListener('visibilitychange', this.onVisibility)
    this.onVisibility()
  }

  suspend(paused) {
    this.paused = paused
    this.onVisibility()
  }

  tick() {
    const currentTime = performance.now()
    this.delta = Math.min(64, currentTime - this.current)
    this.current = currentTime
    this.elapsed += this.delta

    this.trigger('tick')
    if (!this.paused && !document.hidden) this.frame = window.requestAnimationFrame(this.tick)
  }

  destroy() {
    this.paused = true
    window.cancelAnimationFrame(this.frame)
    document.removeEventListener('visibilitychange', this.onVisibility)
    this.off('tick')
  }
}
