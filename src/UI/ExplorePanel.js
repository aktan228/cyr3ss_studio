import WaterRipple from './WaterRipple.js'
import './explore-panel.css'

export default class ExplorePanel {
  constructor(experience) {
    this.experience = experience
    this.root = document.createElement('dialog')
    this.root.className = 'explore-dialog'
    this.root.setAttribute('aria-labelledby', 'explore-title')
    this.root.setAttribute('aria-describedby', 'explore-description')
    this.root.innerHTML = `
      <article class="explore-sheet">
        <div class="explore-water" aria-hidden="true"><canvas></canvas></div>
        <div class="explore-shade" aria-hidden="true"></div>
        <header class="explore-header">
          <span class="explore-chapter">ASTEROID <span class="explore-number">01</span></span>
          <button class="explore-close" type="button" aria-label="Close exploration" autofocus><span aria-hidden="true">×</span></button>
        </header>
        <div class="explore-copy">
          <span class="explore-eyebrow">CYR3S / EXPLORATION</span>
          <h1 id="explore-title">Lorem<br><span>ipsum.</span></h1>
          <p id="explore-description">Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.</p>
          <p>Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.</p>
        </div>
        <footer class="explore-footer"><span>CYR3S.COM</span><span class="explore-footnote">MOVE TO MAKE WAVES <span aria-hidden="true">↗</span></span></footer>
      </article>`
    document.body.append(this.root)
    this.sheet = this.root.querySelector('.explore-sheet')
    this.closeButton = this.root.querySelector('.explore-close')
    this.onCloseClick = () => this.close()
    this.onBackdrop = event => { if (event.target === this.root) this.close() }
    this.onClosed = () => {
      this.water?.reset()
      this.experience.time.off('tick.explore')
      if (this.opener?.isConnected && !this.opener.closest('[hidden]')) this.opener.focus({ preventScroll: true })
    }
    this.stopSceneInput = event => event.stopPropagation()
    this.closeButton.addEventListener('click', this.onCloseClick)
    this.root.addEventListener('click', this.onBackdrop)
    this.root.addEventListener('close', this.onClosed)
    // The document's native modal layer traps focus and makes the HUD inert.
    // Window-level journey listeners still need to be kept out of panel gestures.
    this.blockedEvents = ['wheel', 'keydown', 'pointerdown', 'pointermove', 'pointerup', 'pointercancel']
    this.blockedEvents.forEach(name => this.root.addEventListener(name, this.stopSceneInput))
    this.preference = matchMedia('(prefers-reduced-motion: reduce)')
    this.onPreference = () => {
      this.water?.destroy()
      this.water = null
      this.root.querySelector('canvas').replaceWith(document.createElement('canvas'))
      if (this.isOpen) this.startWater()
    }
    this.preference.addEventListener('change', this.onPreference)
    this.onResize = () => this.water?.resize()
    window.addEventListener('resize', this.onResize)
    this.onTick = () => {
      if (this.isOpen && !document.hidden) this.water?.update(this.experience.time.delta)
    }
  }

  get isOpen() { return this.root.open }

  open(index, opener) {
    if (this.isOpen || index < 0 || index > 2) return
    this.opener = opener
    this.root.querySelector('.explore-number').textContent = String(index + 1).padStart(2, '0')
    const { navigation, camera } = this.experience
    navigation.targetProgress = navigation.progress
    navigation.transitioning = false
    camera.isDragging = false
    camera.angularVelocity = { x: 0, y: 0 }
    this.root.showModal()
    this.startWater()
    this.experience.time.on('tick.explore', this.onTick)
  }

  startWater() {
    if (this.preference.matches) return
    if (!this.water) {
      try {
        this.water = new WaterRipple(this.sheet, this.root.querySelector('canvas'))
      } catch (error) {
        // The CSS image and HTML content remain usable without a second WebGL context.
        console.warn('Explore ripple unavailable:', error)
        return
      }
    }
    this.water.resize()
    this.water.reset()
  }

  close() { if (this.isOpen) this.root.close() }

  destroy() {
    this.close()
    this.experience.time.off('tick.explore')
    this.water?.destroy()
    this.preference.removeEventListener('change', this.onPreference)
    window.removeEventListener('resize', this.onResize)
    this.closeButton.removeEventListener('click', this.onCloseClick)
    this.root.removeEventListener('click', this.onBackdrop)
    this.root.removeEventListener('close', this.onClosed)
    this.blockedEvents.forEach(name => this.root.removeEventListener(name, this.stopSceneInput))
    this.root.remove()
  }
}
