import * as THREE from 'three'
import { createJourneyPath, journeyPose, arrivalDistance, arrivalDirection, VISIT_STOPS } from './JourneyPath.js'

export default class SceneNavigation {
  constructor(experience) {
    this.experience = experience
    this.index = 0
    this.progress = 0
    this.targetProgress = 0
    this.transitioning = false
    this.route = null
    this.lookTarget = new THREE.Vector3()
    this.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
    this.rail = document.querySelector('.world-route')
    this.steps = [...this.rail.querySelectorAll('.world-step')]
    this.hint = document.querySelector('#scroll-hint')
    this.status = document.querySelector('#world-status')
    this.onClick = event => {
      const button = event.target.closest('.world-step')
      if (button && !button.disabled) this.select(Number(button.dataset.progress))
    }
    this.onHint = () => this.select(VISIT_STOPS.find(stop => stop > this.targetProgress + 0.001) ?? VISIT_STOPS.at(-2))
    this.onWheel = event => {
      if (!experience.ready || event.ctrlKey || event.target.closest('.scene-credits[open]')) return
      const pixels = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? experience.sizes.height : 1)
      this.advance(THREE.MathUtils.clamp(pixels, -240, 240) / 3600)
    }
    this.onKey = event => {
      if (!experience.ready || event.target.closest('button,a,input,textarea,select,summary,.scene-credits[open]')) return
      if (['ArrowDown', 'PageDown', ' '].includes(event.key)) { event.preventDefault(); this.advance(0.14) }
      if (['ArrowUp', 'PageUp'].includes(event.key)) { event.preventDefault(); this.advance(-0.14) }
      if (event.key === 'Home') { event.preventDefault(); this.select(0) }
      if (event.key === 'End') { event.preventDefault(); this.select(1) }
    }
    this.onRailKey = event => {
      const available = this.steps.filter(step => !step.disabled)
      const current = available.indexOf(document.activeElement)
      if (current < 0 || !['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
      event.preventDefault()
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? available.length - 1
        : THREE.MathUtils.clamp(current + (event.key === 'ArrowDown' ? 1 : -1), 0, available.length - 1)
      available[next].focus()
    }
    this.onTouchStart = event => {
      if (!experience.ready) return
      if (event.pointerType === 'touch') this.touch = { id: event.pointerId, x: event.clientX, y: event.clientY }
    }
    this.onTouchMove = event => {
      if (event.pointerType !== 'touch' || this.touch?.id !== event.pointerId) return
      const dy = this.touch.y - event.clientY
      const dx = this.touch.x - event.clientX
      this.touch.y = event.clientY; this.touch.x = event.clientX
      if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 1) this.advance(dy / 1700)
      else if (!this.transitioning && this.index !== 5 && Math.abs(dx) > Math.abs(dy)) this.experience.camera.applyOrbitRotation(dx * 0.004, 0)
    }
    this.onTouchEnd = () => { this.touch = null }
    this.rail.addEventListener('click', this.onClick)
    this.rail.addEventListener('keydown', this.onRailKey)
    this.hint.addEventListener('click', this.onHint)
    window.addEventListener('wheel', this.onWheel, { passive: true })
    window.addEventListener('keydown', this.onKey)
    experience.canvas.addEventListener('pointerdown', this.onTouchStart, { passive: true })
    window.addEventListener('pointermove', this.onTouchMove, { passive: true })
    window.addEventListener('pointerup', this.onTouchEnd, { passive: true })
    window.addEventListener('pointercancel', this.onTouchEnd, { passive: true })
    this.updateUI()
  }

  advance(amount) {
    const next = THREE.MathUtils.clamp(this.targetProgress + amount, 0, 1)
    // Catch a stop only when crossing it. Proximity snapping swallowed small
    // wheel/touch deltas while trying to leave HOME or an asteroid.
    const stops = amount > 0 ? VISIT_STOPS : [...VISIT_STOPS].reverse()
    const crossed = stops.find(stop => amount > 0
      ? stop > this.targetProgress && stop <= next
      : stop < this.targetProgress && stop >= next)
    this.select(crossed ?? next)
  }

  select(progress) {
    if (!this.experience.ready) return
    const target = THREE.MathUtils.clamp(progress, 0, 1)
    if (target === this.targetProgress) {
      if (target === 0 && this.progress === 0) this.resetHome()
      return
    }
    const camera = this.experience.camera
    if (!this.route) {
      this.route = createJourneyPath(camera)
      this.experience.world.planetCore.setFlightAxis(this.route.direction)
      this.experience.world.planetCore.setShardTargets(this.route.targets.slice(0, 3))
      this.experience.world.iceAsteroid.setTarget(this.route.targets[3], this.route.approachDirections[3], this.route.up)
      this.experience.world.instagram.setTarget(this.route.targets[4], this.route.approachDirections[4], this.route.up)
      this.experience.world.planetCore.setBurstTargets(this.route.burstTargets)
    } else {
      const stop = VISIT_STOPS.findIndex(value => Math.abs(value - this.progress) < 0.0001)
      if (stop >= 0) {
        const anchor = stop === 0 ? 0 : stop + 1
        this.route.positions[anchor].copy(camera.instance.position)
        this.route.ups[anchor].copy(camera.instance.up)
      }
    }
    this.targetProgress = target
    this.transitioning = true
    camera.isDragging = false
    camera.angularVelocity = { x: 0, y: 0 }
  }

  resetHome() {
    const camera = this.experience.camera
    camera.isDragging = false
    camera.angularVelocity = { x: 0, y: 0 }
    camera.focus.set(0, 0, 0)
    camera.orbitQuaternion.copy(camera.homeQuaternion)
    this.experience.intro.fitCamera()
  }

  resize() {
    if (!this.route) return
    const camera = this.experience.camera, distance = arrivalDistance(camera)
    this.route.targets.forEach((target, index) => this.route.positions[index + 2].copy(target).addScaledVector(arrivalDirection(index,this.route.approachDirections[index],this.route.up), distance))
    const stop = VISIT_STOPS.findIndex(value => Math.abs(value - this.progress) < 0.0001)
    if (stop > 0) {
      camera.distance = distance
      camera.targetDistance = distance
      camera.updateCameraTransform()
      this.route.positions[stop + 1].copy(camera.instance.position)
      this.route.ups[stop + 1].copy(camera.instance.up)
    }
  }

  updateUI() {
    const p = this.progress
    this.index = p < 0.40 ? 0 : p < 0.60 ? 1 : p < 0.75 ? 2 : p < 0.85 ? 3 : p < 0.95 ? 4 : 5
    this.steps.forEach((step, i) => {
      if (i === this.index) step.setAttribute('aria-current', 'step')
      else step.removeAttribute('aria-current')
    })
    let segment = 0
    while (segment < VISIT_STOPS.length - 2 && p > VISIT_STOPS[segment + 1]) segment++
    const fraction = (p - VISIT_STOPS[segment]) / (VISIT_STOPS[segment + 1] - VISIT_STOPS[segment])
    this.rail.style.setProperty('--route-progress', (segment + fraction) / (this.steps.length - 1))
    this.hint.dataset.direction = p > 0.999 ? 'up' : 'down'
    this.hint.setAttribute('aria-label', p > 0.999 ? 'Scroll back to the previous asteroid' : 'Scroll through the asteroids to Instagram')
    const number = Math.max(1, this.index).toString().padStart(2, '0')
    const title = this.index === 5 ? 'INSTAGRAM / @cyr3s_com' : 'ASTEROID ' + number
    const stage = p < 0.001 ? 'HOME WORLD' : p < 0.40 ? 'THREE PLANET FRAGMENTS' : title
    if (this.status.textContent !== stage) this.status.textContent = stage
    const resting = VISIT_STOPS.some(stop => Math.abs(p - stop) < 0.0001)
    document.body.dataset.world = p < 0.001 ? 'home' : resting ? (this.index === 5 ? 'socials' : 'asteroid') : 'journey'
    document.body.dataset.worldTransition = resting ? 'complete' : 'active'
  }

  update() {
    if (!this.experience.ready || !this.route || document.hidden || !this.transitioning) return
    const dt = Math.min(this.experience.time.delta, 64) / 1000
    // Give the crown pass and camera descent time to read, in both directions.
    const atHologram = this.progress > 0.9 || (this.progress === 0.9 && this.targetProgress > 0.9)
    const response = atHologram && !this.reducedMotion.matches ? 2.5 : 18
    this.progress += (this.targetProgress - this.progress) * (1 - Math.exp(-dt * response))
    if (Math.abs(this.targetProgress - this.progress) < 0.0001) this.progress = this.targetProgress
    const p = this.progress, camera = this.experience.camera, world = this.experience.world
    const stop = VISIT_STOPS.findIndex(value => Math.abs(p - value) < 0.0001 && this.targetProgress === value)
    const atHome = p === 0
    world.iceAsteroid.group.visible = !atHome && p < 0.97
    const reduced = this.reducedMotion.matches
    world.planetCore.group.visible = true
    world.planetCore.setFracture(reduced ? (p < 0.35 ? 0 : 1) : THREE.MathUtils.clamp(p / 0.38, 0, 1))
    this.experience.postProcessing?.setJourney(p, reduced)
    const reducedIndex = p < 0.35 ? 0 : p < 0.60 ? 1 : p < 0.75 ? 2 : p < 0.85 ? 3 : p < 0.95 ? 4 : 5
    journeyPose(this.route, reduced ? VISIT_STOPS[reducedIndex] : p, camera.instance.position, this.lookTarget, camera.instance.up)
    camera.instance.lookAt(this.lookTarget)
    world.nebula.setReveal(1)
    world.stars.setReveal(1)
    this.updateUI()
    if (stop >= 0) {
      this.transitioning = false
      camera.focus.copy(atHome ? new THREE.Vector3() : this.route.targets[stop - 1])
      camera.distance = atHome ? this.route.homeDistance : camera.instance.position.distanceTo(camera.focus)
      camera.targetDistance = camera.distance
      camera.orbitQuaternion.copy(camera.instance.quaternion)
      camera.updateCameraTransform()
      if (atHome) { this.route = null; world.iceAsteroid.group.visible = false }
    }
  }

  destroy() {
    this.rail.removeEventListener('click', this.onClick)
    this.rail.removeEventListener('keydown', this.onRailKey)
    this.hint.removeEventListener('click', this.onHint)
    window.removeEventListener('wheel', this.onWheel)
    window.removeEventListener('keydown', this.onKey)
    this.experience.canvas.removeEventListener('pointerdown', this.onTouchStart)
    window.removeEventListener('pointermove', this.onTouchMove)
    window.removeEventListener('pointerup', this.onTouchEnd)
    window.removeEventListener('pointercancel', this.onTouchEnd)
  }
}


