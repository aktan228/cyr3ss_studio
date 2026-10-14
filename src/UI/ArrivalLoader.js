import { LoadingManager } from 'three'

export default class ArrivalLoader {
  constructor(onReady) {
    this.root = document.querySelector('#arrival-loader')
    this.status = this.root.querySelector('.arrival-status')
    this.groups = [...this.root.querySelectorAll('.arrival-coordinate')]
    this.values = ['003.000', '026.010', '000.001']
    this.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
    this.started = performance.now()
    this.finished = false
    this.failed = false
    this.onReady = onReady
    this.manager = new LoadingManager()
    this.manager.onLoad = () => this.complete()
    this.manager.onError = () => this.fail('SIGNAL LOST — PLEASE RETRY')
    this.root.querySelector('button').addEventListener('click', () => location.reload())
    if (!this.reducedMotion) {
      this.scramble = setInterval(() => {
        this.groups.forEach(group => {
          if (!group.classList.contains('is-locked')) {
            group.querySelector('strong').textContent = (Math.random() * 999).toFixed(3).padStart(7, '0')
          }
        })
      }, 85)
    }
    this.timeout = setTimeout(() => this.fail('CONNECTION TIMED OUT — PLEASE RETRY'), 30000)
  }

  lock(index) {
    this.groups[index].classList.add('is-locked')
    this.groups[index].querySelector('strong').textContent = this.values[index]
  }

  complete() {
    if (this.failed || this.finished) return
    this.finished = true
    clearTimeout(this.timeout)
    // Allow the scene to render behind the opaque overlay before revealing it.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (this.failed) return
      const settle = this.reducedMotion ? 0 : Math.max(0, 900 - (performance.now() - this.started))
      this.settleTimer = setTimeout(() => {
        if (this.failed) return
        this.groups.forEach((_group, index) => this.lock(index))
        clearInterval(this.scramble)
        this.showConnected()
      }, settle)
    }))
  }

  async showConnected() {
    if (!this.reducedMotion) {
      this.statusAnimation = this.status.animate([
        { opacity: 1, transform: 'translateY(0)', filter: 'blur(0)' },
        { opacity: 0, transform: 'translateY(-8px)', filter: 'blur(3px)' },
      ], { duration: 200, easing: 'ease-in', fill: 'forwards' })
      try { await this.statusAnimation.finished } catch { return }
    }
    if (this.failed) return
    this.status.textContent = 'CONNECTED'
    this.root.classList.add('is-connected')
    if (!this.reducedMotion) {
      this.statusAnimation.cancel()
      this.statusAnimation = this.status.animate([
        { opacity: 0, transform: 'translateY(8px)', filter: 'blur(3px)' },
        { opacity: 1, transform: 'translateY(0)', filter: 'blur(0)' },
      ], { duration: 360, easing: 'cubic-bezier(.16, 1, .3, 1)', fill: 'forwards' })
      try { await this.statusAnimation.finished } catch { return }
      if (this.failed) return
      this.statusAnimation.cancel()
      this.emitParticles()
    }
    this.revealTimer = setTimeout(() => {
      this.root.classList.add('is-leaving')
      this.onReady()
      this.removeTimer = setTimeout(() => this.root.remove(), this.reducedMotion ? 0 : 650)
    }, this.reducedMotion ? 0 : 1100)
  }

  emitParticles() {
    // Sample the actual word silhouette, so sparks emerge from every letter.
    const rect = this.status.getBoundingClientRect()
    const style = getComputedStyle(this.status)
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d')
    if (!context) return
    canvas.width = Math.ceil(rect.width)
    canvas.height = Math.ceil(rect.height)
    context.font = style.font
    context.letterSpacing = style.letterSpacing
    context.fillStyle = '#fff'
    context.textBaseline = 'middle'
    context.fillText('CONNECTED', 0, rect.height / 2)
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data
    const points = []
    for (let y = 0; y < canvas.height; y += 2) {
      for (let x = 0; x < canvas.width; x += 2) {
        if (pixels[(y * canvas.width + x) * 4 + 3] > 100) points.push({ x, y })
      }
    }
    const layer = document.createElement('div')
    layer.className = 'arrival-particles'
    layer.setAttribute('aria-hidden', 'true')
    const count = Math.min(140, points.length)
    for (let i = 0; i < count; i++) {
      const point = points[Math.floor(i * points.length / count)]
      const spark = document.createElement('i')
      const angle = Math.random() * Math.PI * 2
      const distance = 24 + Math.random() * 75
      spark.style.left = (rect.left + point.x) + 'px'
      spark.style.top = (rect.top + point.y) + 'px'
      spark.style.setProperty('--dx', (Math.cos(angle) * distance) + 'px')
      spark.style.setProperty('--dy', (Math.sin(angle) * distance) + 'px')
      spark.style.setProperty('--delay', (Math.random() * 120) + 'ms')
      layer.appendChild(spark)
    }
    this.root.appendChild(layer)
  }

  fail(message = 'UNABLE TO START — PLEASE RETRY') {
    if (this.failed) return
    this.failed = true
    this.statusAnimation?.cancel()
    clearInterval(this.scramble)
    clearTimeout(this.timeout)
    clearTimeout(this.settleTimer)
    clearTimeout(this.revealTimer)
    this.status.textContent = message
    this.root.classList.add('is-error')
    this.root.querySelector('button').hidden = false
  }
}
