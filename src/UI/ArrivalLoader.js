import { LoadingManager } from 'three'
import ArrivalMark from './ArrivalMark.js'

export default class ArrivalLoader {
  constructor(onReady, prepareScene) {
    this.root = document.querySelector('#arrival-loader')
    this.status = this.root.querySelector('.arrival-status')
    this.number = this.root.querySelector('.arrival-number')
    this.meter = this.root.querySelector('.arrival-meter')
    this.retry = this.root.querySelector('.arrival-retry')
    this.motion = matchMedia('(prefers-reduced-motion: reduce)')
    this.mark = new ArrivalMark(this.root, this.motion)
    this.lastTick = performance.now()
    this.progress = 0
    this.target = 0
    this.finished = false
    this.failed = false
    this.onReady = onReady
    this.prepareScene = prepareScene
    this.manager = new LoadingManager()
    this.manager.onProgress = (_url, loaded, total) => {
      this.target = Math.max(this.target, Math.min(90, loaded / total * 90))
    }
    this.manager.onLoad = () => this.complete()
    this.manager.onError = () => this.fail('SIGNAL LOST — PLEASE RETRY')
    this.onRetry = () => location.reload()
    this.retry.addEventListener('click', this.onRetry)
    this.tick = setInterval(() => this.update(), 32)
    this.timeout = setTimeout(() => this.fail('CONNECTION TIMED OUT — PLEASE RETRY'), 30000)
  }

  update() {
    if (this.destroyed || this.failed || this.revealed) return
    const now = performance.now()
    const dt = Math.min(120, now - this.lastTick)
    this.lastTick = now
    const delta = this.target - this.progress
    if (delta <= 0) return
    // Do not let the meter race far ahead of the number on a warm cache.
    const duration = this.finished ? 58 : this.preparing ? 93 : 125
    this.progress += (this.motion.matches || document.hidden || delta < .35)
      ? delta : delta * (1 - Math.exp(-dt / duration))
    const percent = Math.floor(this.progress)
    if (percent !== this.lastPercent) {
      this.number.textContent = percent + '%'
      this.meter.setAttribute('aria-valuenow', percent)
      this.mark.setProgress(percent / 100)
      this.lastPercent = percent
    }
    this.meter.style.setProperty('--progress', this.progress / 100)
    if (this.finished && percent === 100) this.reveal()
  }

  async complete() {
    if (this.destroyed || this.failed || this.preparing || this.finished) return
    this.preparing = true
    clearTimeout(this.timeout)
    this.target = 90
    this.status.textContent = 'PREPARING SCENE'
    this.root.classList.add('is-preparing')
    try {
      await this.prepareScene?.(fraction => {
        this.target = Math.max(this.target, 90 + 10 * fraction)
        this.update()
      })
      if (this.destroyed || this.failed) return
      this.target = 100
      this.finished = true
      this.update()
    } catch (error) {
      console.error('Unable to prepare the opening frame', error)
      this.fail()
    }
  }

  reveal() {
    if (this.revealed || this.failed) return
    this.revealed = true
    clearInterval(this.tick)
    this.root.classList.add('is-complete')
    this.status.textContent = 'LOADING COMPLETE'
    this.mark.leave()
    this.revealTimer = setTimeout(() => {
      if (this.failed) return
      this.root.classList.add('is-leaving')
      this.onReady()
      this.removeTimer = setTimeout(() => {
        this.root.remove()
        this.destroy()
      }, this.motion.matches ? 0 : 480)
    }, this.motion.matches ? 0 : 90)
  }

  clearTimers() {
    clearInterval(this.tick)
    clearTimeout(this.timeout)
    clearTimeout(this.revealTimer)
    clearTimeout(this.removeTimer)
  }

  fail(message = 'UNABLE TO START — PLEASE RETRY') {
    if (this.destroyed || this.failed) return
    this.failed = true
    this.clearTimers()
    this.mark.destroy()
    this.status.textContent = message
    this.root.classList.remove('is-leaving')
    this.root.classList.add('is-error')
    this.retry.hidden = false
  }

  destroy() {
    this.destroyed = true
    this.clearTimers()
    this.mark.destroy()
    this.retry.removeEventListener('click', this.onRetry)
    this.manager.onLoad = this.manager.onProgress = this.manager.onError = undefined
  }
}
