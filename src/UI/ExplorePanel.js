import { VISIT_STOPS } from '../Experience/JourneyPath.js'
import { asteroidNumber, asteroidProjects } from './asteroid-projects.js'
import './explore-panel.css'

const projectPrefix = '#/projects/'
const projectIndex = () => asteroidProjects.findIndex(project => location.hash === projectPrefix + project.slug)

export default class ExplorePanel {
  constructor(experience) {
    this.experience = experience
    this.index = -1
    this.requested = projectIndex()
    this.root = document.createElement('dialog')
    this.root.className = 'explore-dialog'
    this.root.setAttribute('aria-labelledby', 'explore-title')
    this.root.innerHTML = `
      <article class="explore-sheet">
        <header class="explore-header">
          <span class="explore-chapter"></span>
          <button class="explore-close" type="button" autofocus>Close <span aria-hidden="true">×</span></button>
        </header>
        <div class="explore-copy">
          <h1 id="explore-title"></h1>
          <section aria-labelledby="explore-summary">
            <h2 id="explore-summary">Summary</h2>
            <div class="explore-description-wrap">
              <p class="explore-description"></p>
              <div class="explore-fluid" aria-hidden="true"></div>
            </div>
          </section>
          <section class="explore-discover" aria-labelledby="explore-links">
            <h2 id="explore-links">Discover</h2>
            <ul></ul>
          </section>
          <a class="explore-visit" hidden>Visit <span aria-hidden="true">↗</span></a>
        </div>
      </article>`
    document.body.append(this.root)
    this.closeButton = this.root.querySelector('.explore-close')
    this.description = this.root.querySelector('.explore-description')
    this.fluidHost = this.root.querySelector('.explore-fluid')
    this.preference = matchMedia('(prefers-reduced-motion: reduce)')
    this.prewarmed = false
    this.prewarmHandle = null
    this.prewarmViaIdle = false
    this.fluidModulePromise = null
    this.fluidController = null
    this.fluidMountRaf = 0
    this.events = new AbortController()
    const options = { signal: this.events.signal }
    this.preference.addEventListener('change', () => {
      if (this.preference.matches) this.stopFluid(true)
      else if (this.isOpen && !this.closing) this.startFluid()
    }, options)
    const { canvas, asteroidHologram } = experience
    asteroidHologram.explore.addEventListener('pointerenter', () => this.prewarm(), { passive: true, signal: this.events.signal })
    asteroidHologram.explore.addEventListener('focus', () => this.prewarm(), { passive: true, signal: this.events.signal })
    canvas.addEventListener('pointerdown', event => {
      this.tap = null
      if (event.isPrimary && event.button === 0 && asteroidHologram.hits(event.clientX, event.clientY)) {
        this.tap = { id: event.pointerId, x: event.clientX, y: event.clientY, index: asteroidHologram.index }
      }
    }, options)
    window.addEventListener('pointermove', event => {
      const tap = this.tap
      if (tap?.id === event.pointerId && Math.hypot(event.clientX - tap.x, event.clientY - tap.y) >= 6) this.tap = null
    }, options)
    window.addEventListener('pointercancel', () => { this.tap = null }, options)
    window.addEventListener('pointerup', event => {
      const tap = this.tap
      this.tap = null
      if (tap?.id === event.pointerId && tap.index === asteroidHologram.index && event.target === canvas
        && Math.hypot(event.clientX - tap.x, event.clientY - tap.y) < 6
        && asteroidHologram.hits(event.clientX, event.clientY)) {
        this.open(tap.index, asteroidHologram.explore)
      }
    }, options)
    this.closeButton.addEventListener('click', () => this.close(), options)
    this.root.addEventListener('cancel', event => {
      event.preventDefault()
      this.close()
    }, options)
    this.root.addEventListener('click', event => {
      if (event.target === this.root) this.close()
    }, options)
    for (const name of ['wheel', 'keydown', 'pointerdown', 'pointermove', 'pointerup', 'pointercancel']) {
      this.root.addEventListener(name, event => event.stopPropagation(), options)
    }

    const syncLocation = () => {
      this.returning = false
      this.requested = projectIndex()
      if (this.isOpen && this.index !== this.requested) this.hide()
    }
    window.addEventListener('popstate', syncLocation, options)
    window.addEventListener('hashchange', syncLocation, options)
    experience.time.on('tick.explore', () => this.update())
  }

  get isOpen() { return this.root.open }

  update() {
    if (this.experience.ready && !this.prewarmed && this.prewarmHandle === null
      && this.experience.navigation.progress >= 0.45 && !document.hidden) {
      const run = () => {
        this.prewarmHandle = null
        this.prewarm()
      }
      if (typeof window.requestIdleCallback === 'function') {
        this.prewarmViaIdle = true
        this.prewarmHandle = window.requestIdleCallback(run, { timeout: 600 })
      } else {
        this.prewarmViaIdle = false
        this.prewarmHandle = setTimeout(run, 200)
      }
    }
    if (this.isOpen || this.requested < 0 || !this.experience.ready || document.hidden
      || this.experience.contactPanel?.isOpen) return

    const navigation = this.experience.navigation
    const stop = VISIT_STOPS[this.requested + 1]
    if (navigation.progress === stop && !navigation.transitioning) {
      this.show(this.requested, this.experience.asteroidHologram.explore)
    } else if (!navigation.transitioning || navigation.targetProgress !== stop) {
      navigation.select(stop, true)
    }
  }

  open(index, opener) {
    if (this.isOpen || !asteroidProjects[index] || this.returning || this.experience.contactPanel?.isOpen) return
    history.pushState({ ...history.state, asteroidExplore: true }, '', projectPrefix + asteroidProjects[index].slug)
    this.requested = index
    this.show(index, opener)
  }

  show(index, opener) {
    const project = asteroidProjects[index]
    this.index = index
    this.opener = opener
    this.root.querySelector('.explore-chapter').textContent = `ASTEROID ${asteroidNumber(index)}`
    this.root.querySelector('#explore-title').textContent = project.title
    this.description.textContent = project.summary
    const discover = this.root.querySelector('.explore-discover')
    const links = project.links ?? []
    discover.hidden = !links.length
    discover.querySelector('ul').replaceChildren(...links.map(({ label, href }) => {
      const item = document.createElement('li')
      const link = document.createElement('a')
      link.href = href
      link.textContent = label + ' ↗'
      item.append(link)
      return item
    }))
    const visit = this.root.querySelector('.explore-visit')
    visit.hidden = !project.website
    if (project.website) visit.href = project.website
    else visit.removeAttribute('href')

    const { navigation, camera } = this.experience
    navigation.targetProgress = navigation.progress
    navigation.transitioning = false
    navigation.touch = null
    camera.isDragging = false
    camera.angularVelocity = { x: 0, y: 0 }
    this.root.showModal()
    document.body.dataset.exploreOpen = ''
    this.root.scrollTop = 0
    if (!this.preference.matches) {
      this.animation?.cancel()
      this.animation = this.root.animate(
        [{ opacity: 0 }, { opacity: 1 }],
        { duration: 360, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
      )
    }
    this.startFluid()
  }

  prewarm() {
    if (this.prewarmed || this.preference.matches || !matchMedia('(any-hover: hover)').matches) return
    this.prewarmed = true
    this.experience.postProcessing?.warmExploreWater()
    this.fluidModulePromise ??= import('./ExploreFluidMount.tsx').catch(() => null)
  }

  async startFluid() {
    if (this.preference.matches || this.fluidToken || !matchMedia('(any-hover: hover)').matches) return
    const token = Symbol()
    this.fluidToken = token
    this.disposeWater = this.experience.postProcessing?.startExploreWater(this.root)
    if (this.animation) {
      await this.animation.finished.catch(() => {})
      if (this.fluidToken !== token) return
    }
    if (this.fluidController) {
      this.fluidController.refresh()
      return
    }
    try {
      this.fluidModulePromise ??= import('./ExploreFluidMount.tsx')
      const mod = await this.fluidModulePromise
      if (!mod || this.fluidToken !== token) return
      const { mountExploreFluid } = mod
      this.fluidController = mountExploreFluid(this.fluidHost, this.description)
    } catch (error) {
      console.warn('Explore liquid text unavailable:', error)
    }
  }

  stopFluid(destroy = false) {
    if (this.fluidMountRaf) {
      cancelAnimationFrame(this.fluidMountRaf)
      this.fluidMountRaf = 0
    }
    this.fluidToken = null
    this.disposeWater?.(destroy)
    this.disposeWater = null
    if (destroy) {
      this.fluidController?.unmount()
      this.fluidController = null
    } else {
      this.fluidController?.clear()
    }
  }

  close() {
    if (!this.isOpen || this.returning || this.closing) return
    if (history.state?.asteroidExplore && projectIndex() === this.index) {
      this.returning = true
      history.back()
      return
    }
    const url = new URL(location.href)
    url.hash = ''
    history.replaceState(history.state, '', url)
    this.requested = -1
    this.hide()
  }

  async hide() {
    if (this.closing || !this.isOpen) return
    this.closing = true
    this.stopFluid(this.preference.matches)
    delete document.body.dataset.exploreOpen
    const opacity = getComputedStyle(this.root).opacity
    this.animation?.cancel()
    if (!this.preference.matches) {
      this.animation = this.root.animate(
        [{ opacity }, { opacity: 0 }],
        { duration: 320, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' },
      )
      await this.animation.finished.catch(() => {})
    }
    this.finishClose(this.preference.matches)
  }

  finishClose(immediate = false) {
    if (!this.isOpen) return
    this.stopFluid(immediate)
    delete document.body.dataset.exploreOpen
    this.root.close()
    this.animation?.cancel()
    this.closing = false
    this.index = -1
    if (this.opener?.isConnected && !this.opener.closest('[hidden]')) this.opener.focus({ preventScroll: true })
  }

  destroy() {
    if (this.prewarmHandle !== null) {
      if (this.prewarmViaIdle && typeof window.cancelIdleCallback === 'function') window.cancelIdleCallback(this.prewarmHandle)
      else clearTimeout(this.prewarmHandle)
      this.prewarmHandle = null
    }
    this.events.abort()
    this.experience.time.off('tick.explore')
    this.finishClose(true)
    this.stopFluid(true)
    this.root.remove()
  }
}
