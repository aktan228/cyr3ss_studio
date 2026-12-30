import { sampleC3 } from '../Experience/World/InstagramHologram.js'

// Draw independently of main-thread GLB parsing and shader compilation.
// The wordmark and progress readout also work without OffscreenCanvas.
export default class ArrivalMark {
  constructor(root, motion) {
    this.root = root
    const canvas = root.querySelector('.arrival-particles')
    if (!canvas?.transferControlToOffscreen || !window.Worker) return
    try {
      const worker = new Worker(new URL('./arrival-particles.worker.js', import.meta.url), {type: 'module'})
      this.worker = worker
      worker.onerror = () => this.destroy()
      worker.onmessage = () => {
        root.classList.add('has-hologram')
        // Begin the turn only once the main thread can show the first frame.
        worker.postMessage({start: true})
      }
      const compact = window.innerWidth < 768
      const points = sampleC3(compact ? 10500 : 18000)
      const surface = canvas.transferControlToOffscreen()
      const buffers = Object.values(points).map(array => array.buffer)
      worker.postMessage({surface, points, reduced: motion.matches, hidden: document.hidden,
        width: Math.min(1440, Math.round(canvas.clientWidth * Math.min(devicePixelRatio, 2)))},
        [surface, ...buffers])
      this.events = new AbortController()
      const options = {signal: this.events.signal}
      const visibility = () => worker.postMessage({hidden: document.hidden, reduced: motion.matches})
      document.addEventListener('visibilitychange', visibility, options)
      motion.addEventListener('change', visibility, options)
    } catch {
      this.destroy()
    }
  }

  setProgress(progress) {
    this.worker?.postMessage({progress})
  }

  leave() {
    this.worker?.postMessage({leaving: true})
  }

  destroy() {
    this.events?.abort()
    this.worker?.terminate()
    this.worker = null
    this.root.classList.remove('has-hologram')
  }
}
