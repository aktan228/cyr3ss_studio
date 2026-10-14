import * as THREE from 'three'

export default class SceneNavigation {
  constructor(experience) {
    this.experience = experience
    this.index = 0
    this.progress = 0
    this.targetProgress = 0
    this.transitioning = false
    this.route = null
    this.projectCenter = new THREE.Vector3(9, -0.8, -6.5)
    this.lookTarget = new THREE.Vector3()
    this.up = new THREE.Vector3(0, 1, 0)
    this.rollAxis = new THREE.Vector3()
    this.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
    this.home = experience.world.planetCore.group
    this.project = experience.world.projectPlanet.group
    this.project.position.copy(this.projectCenter)
    this.chapterNavigation = document.querySelector('.world-route')
    this.steps = [...this.chapterNavigation.querySelectorAll('.world-step')]
    this.hint = document.querySelector('#scroll-hint')
    this.caption = document.querySelector('#project-caption')
    this.status = document.querySelector('#world-status')
    this.onChapterClick = event => {
      const button = event.target.closest('.world-step')
      if (button && !button.disabled && button.dataset.progress !== undefined) this.select(Number(button.dataset.progress))
    }
    this.onChapterKey = event => {
      const available = this.steps.filter(step => !step.disabled)
      const index = available.indexOf(document.activeElement)
      if (index < 0) return
      let target = index
      if (event.key === 'ArrowDown') target = Math.min(available.length - 1, index + 1)
      else if (event.key === 'ArrowUp') target = Math.max(0, index - 1)
      else if (event.key === 'Home') target = 0
      else if (event.key === 'End') target = available.length - 1
      else return
      event.preventDefault()
      available[target].focus()
    }
    this.onHint = () => this.advance(this.targetProgress >= 1 ? -0.25 : 0.25)
    this.chapterNavigation.addEventListener('click', this.onChapterClick)
    this.chapterNavigation.addEventListener('keydown', this.onChapterKey)
    this.hint.addEventListener('click', this.onHint)
    this.updateUI()
    this.onWheel = event => {
      if (!experience.ready || event.ctrlKey || event.target.closest('.scene-credits[open]')) return
      const pixels = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? experience.sizes.height : 1)
      // Wheel and trackpad both drive distance along the route, never a timed autoplay.
      this.advance(THREE.MathUtils.clamp(pixels, -220, 220) / 2000)
    }
    this.onKey = event => {
      if (!experience.ready || event.target.closest('button, a, input, textarea, select, summary, .scene-credits[open]')) return
      if (['ArrowDown', 'PageDown', ' '].includes(event.key)) { event.preventDefault(); this.advance(0.15) }
      if (['ArrowUp', 'PageUp'].includes(event.key)) { event.preventDefault(); this.advance(-0.15) }
      if (event.key === 'Home') { event.preventDefault(); this.select(0) }
    }
    this.onTouchStart = event => { if (event.pointerType === 'touch') this.touchY = event.clientY }
    this.onTouchMove = event => {
      if (event.pointerType !== 'touch' || this.touchY == null) return
      const delta = this.touchY - event.clientY
      this.touchY = event.clientY
      if (Math.abs(delta) > 1) this.advance(delta / 900)
    }
    this.onTouchEnd = () => { this.touchY = null }
    window.addEventListener('wheel', this.onWheel, { passive: true })
    window.addEventListener('keydown', this.onKey)
    experience.canvas.addEventListener('pointerdown', this.onTouchStart, { passive: true })
    window.addEventListener('pointermove', this.onTouchMove, { passive: true })
    window.addEventListener('pointerup', this.onTouchEnd, { passive: true })
    window.addEventListener('pointercancel', this.onTouchEnd, { passive: true })
  }

  createRoute() {
    const camera = this.experience.camera
    const d = camera.distance
    const start = camera.instance.position.clone()
    const side = start.clone().applyAxisAngle(this.up, -0.78).multiplyScalar(0.88)
    side.y += 0.7
    this.route = new THREE.CatmullRomCurve3([
      start, side,
      new THREE.Vector3(2.8, 1.8, 1.4),
      new THREE.Vector3(5.8, 1.2, -1.4),
      this.projectCenter.clone().add(new THREE.Vector3(d * 0.65, 0.8, d * 0.6)),
      this.projectCenter.clone().add(new THREE.Vector3(0, 0, d)),
    ], false, 'centripetal')
    this.startUp = camera.instance.up.clone()
  }

  advance(delta) {
    this.select(THREE.MathUtils.clamp(this.targetProgress + delta, 0, 1))
  }

  select(progress) {
    if (!this.experience.ready) return
    const target = THREE.MathUtils.clamp(progress, 0, 1)
    if (target === this.targetProgress) return
    if (!this.route) this.createRoute()
    else if (this.progress === 1 && !this.transitioning) {
      // A visitor may rotate the project before starting the return journey.
      this.route.points[this.route.points.length - 1].copy(this.experience.camera.instance.position)
      this.route.updateArcLengths()
    }
    this.targetProgress = target
    this.transitioning = true
    this.experience.camera.isDragging = false
    this.experience.camera.angularVelocity = { x: 0, y: 0 }
    this.experience.world.planetCore.pointerActive = false
    this.experience.world.planetCore.scanner.update(null)
  }

  updateUI() {
    const p = this.progress
    const home = p < 0.001
    const project = p > 0.999
    // Mark real worlds, not the intermediate phases of the camera flight.
    const chapter = p > 0.5 ? 1 : 0
    this.steps.forEach((step, index) => {
      if (index === chapter) step.setAttribute('aria-current', 'step')
      else step.removeAttribute('aria-current')
    })
    this.chapterNavigation.style.setProperty('--route-progress', p / (this.steps.length - 1))
    this.hint.dataset.direction = project ? 'up' : 'down'
    this.hint.setAttribute('aria-label', project ? 'Scroll back to the previous chapter' : 'Scroll to the next chapter')
    this.caption.hidden = p < 0.86
    this.caption.style.opacity = THREE.MathUtils.smoothstep(p, 0.86, 0.98)
    const stage = home ? 'HOME WORLD' : project ? 'PROJECT WORLD · CONCEPT'
      : p < 0.30 ? '01 / LEAVING ORBIT' : p < 0.66 ? '02 / DEEP SPACE' : '03 / APPROACH'
    if (this.status.textContent !== stage) this.status.textContent = stage
    document.body.dataset.world = home ? 'home' : project ? 'project' : 'journey'
    document.body.dataset.worldTransition = home || project ? 'complete' : 'active'
  }

  update() {
    if (!this.experience.ready || !this.route || document.hidden || !this.transitioning) return
    const dt = Math.min(this.experience.time.delta, 64) / 1000
    // Short damping only follows input. Releasing the wheel cannot finish the trip.
    this.progress += (this.targetProgress - this.progress) * (1 - Math.exp(-dt * 9))
    if (Math.abs(this.targetProgress - this.progress) < 0.0001) this.progress = this.targetProgress
    const p = this.progress
    const atHome = p === 0 && this.targetProgress === 0
    const atProject = p === 1 && this.targetProgress === 1
    this.transitioning = !atHome && !atProject
    this.index = p > 0.5 ? 1 : 0
    const camera = this.experience.camera
    if (this.reducedMotion.matches) {
      this.home.visible = p < 0.5
      this.project.visible = p >= 0.5
      camera.focus.copy(p < 0.5 ? this.home.position : this.projectCenter)
      camera.orbitQuaternion.identity()
      camera.updateCameraTransform()
    } else {
      this.home.visible = p < 0.86
      this.project.visible = p > 0.16
      this.route.getPoint(p, camera.instance.position)
      const lookBlend = THREE.MathUtils.smoothstep(p, 0.46, 0.60)
      this.lookTarget.copy(this.projectCenter).multiplyScalar(lookBlend)
      this.rollAxis.copy(this.lookTarget).sub(camera.instance.position).normalize()
      camera.instance.up.copy(this.startUp).lerp(this.up, Math.min(1, p * 3)).normalize()
        .applyAxisAngle(this.rollAxis, Math.sin(p * Math.PI * 2) * 0.12)
      camera.instance.lookAt(this.lookTarget)
    }
    this.updateUI()
    if (atHome || atProject) {
      camera.focus.copy(atHome ? this.home.position : this.projectCenter)
      // Align the orbital camera offset with the arrival position.
      const direction = camera.instance.position.clone().sub(camera.focus).normalize()
      camera.orbitQuaternion.setFromUnitVectors(new THREE.Vector3(0,0,1), direction)
      camera.updateCameraTransform()
      if (atHome) this.route = null
    }
  }

  destroy() {
    window.removeEventListener('wheel', this.onWheel)
    window.removeEventListener('keydown', this.onKey)
    this.experience.canvas.removeEventListener('pointerdown', this.onTouchStart)
    window.removeEventListener('pointermove', this.onTouchMove)
    window.removeEventListener('pointerup', this.onTouchEnd)
    window.removeEventListener('pointercancel', this.onTouchEnd)
    this.chapterNavigation.removeEventListener('click', this.onChapterClick)
    this.chapterNavigation.removeEventListener('keydown', this.onChapterKey)
    this.hint.removeEventListener('click', this.onHint)
  }
}
