import { LoadingManager } from 'three'

export default class ArrivalLoader {
  constructor(onReady, prepareScene) {
    this.root = document.querySelector('#arrival-loader')
    this.status = this.root.querySelector('.arrival-status')
    this.number = this.root.querySelector('.arrival-number')
    this.meter = this.root.querySelector('.arrival-meter')
    this.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
    this.started = performance.now()
    this.progress = 0
    this.target = 0
    this.finished = false
    this.failed = false
    this.onReady = onReady
    this.prepareScene = prepareScene
    this.manager = new LoadingManager()
    this.manager.onProgress = (_url, loaded, total) => {
      this.target = Math.max(this.target, Math.min(94, loaded / total * 94))
    }
    this.manager.onLoad = () => this.complete()
    this.manager.onError = () => this.fail('SIGNAL LOST — PLEASE RETRY')
    this.root.querySelector('button').addEventListener('click', () => location.reload())
    this.tick = setInterval(() => this.update(), 50)
    this.timeout = setTimeout(() => this.fail('CONNECTION TIMED OUT — PLEASE RETRY'), 30000)
  }

  update() {
    if (this.failed) return
    // Asset counts set the target; 100% requires LoadingManager completion.
    const ceiling = this.reducedMotion ? 100 : Math.min(100, (performance.now() - this.started) / 28)
    const destination = Math.min(this.target, ceiling)
    this.progress = (this.reducedMotion || document.hidden)
      ? destination
      : Math.min(destination, this.progress + Math.max(0.6, (destination - this.progress) * 0.24))
    const percent = Math.floor(this.progress)
    this.number.textContent = `${percent}%`
    this.number.dataset.value = `${percent}%`
    this.meter.style.setProperty('--progress', percent / 100)
    this.meter.setAttribute('aria-valuenow', percent)
    if (this.finished && percent === 100) this.reveal()
  }

  complete() {
    if (this.failed || this.finished) return
    this.finished = true
    clearTimeout(this.timeout)
    const nextFrame = fn => {
      let called = false
      const run = () => { if (called) return; called = true; fn() }
      if (document.hidden) {
        setTimeout(run, 16)
      } else {
        requestAnimationFrame(run)
        setTimeout(run, 120)
      }
    }
    nextFrame(() => {
      if (this.failed) return
      try {
        this.prepareScene?.()
      } catch (error) {
        console.warn('Unable to prepare the first HOME frame:', error)
      }
      nextFrame(() => {
        if (!this.failed) this.target = 100
      })
    })
  }

  reveal() {
    clearInterval(this.tick)
    this.root.classList.add('is-complete')
    this.status.textContent = 'LOADING COMPLETE'
    this.revealTimer = setTimeout(() => {
      if (this.failed) return
      this.root.classList.add('is-leaving')
      // EclipseIntro owns the planet reveal, unchanged.
      this.onReady()
      this.removeTimer = setTimeout(() => this.root.remove(), this.reducedMotion ? 0 : 200)
    }, this.reducedMotion ? 0 : 450)
  }

  fail(message = 'UNABLE TO START — PLEASE RETRY') {
    if (this.failed) return
    this.failed = true
    clearInterval(this.tick)
    clearTimeout(this.timeout)
    clearTimeout(this.revealTimer)
    clearTimeout(this.removeTimer)
    this.status.textContent = message
    this.root.classList.remove('is-leaving')
    this.root.classList.add('is-error')
    this.root.querySelector('button').hidden = false
  }
}
