import * as THREE from 'three'
import { createJourneyPath, refreshAsteroidArcs, journeyPose, arrivalDistance, arrivalDirection, VISIT_STOPS } from './JourneyPath.js'
import JourneyFlight, { advanceJourney } from './JourneyFlight.js'
import { InspectionRejoin } from './JourneyInput.js'

export default class SceneNavigation {
  constructor(experience) {
    this.experience = experience
    this.index = 0
    this.progress = 0
    this.targetProgress = 0
    this.transitioning = false
    this.route = null
    this.manual = false
    this.inputStopHeld = false
    this.lastWheelTime = -Infinity
    this.wheelDelta = 0
    this.inputDirection = 0
    this.lookTarget = new THREE.Vector3()
    this.flight = new JourneyFlight()
    this.inspectionRejoin = new InspectionRejoin()
    this.referenceCamera = new THREE.PerspectiveCamera()
    this.referenceFocus = new THREE.Vector3()
    this.inspecting = false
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
      const now = event.timeStamp ?? performance.now()
      // A physical wheel notch is fresh intent even without a 250ms pause.
      // Firefox reports lines; Chromium reports pixels with a legacy 120-unit
      // wheel delta. Precision trackpad streams still keep their inertia lock.
      const notch = event.deltaMode === 1 || (event.deltaMode === 0
        && Math.abs(event.wheelDeltaY ?? event.wheelDelta ?? 0) === 120
        && Math.abs(event.deltaY) >= 40)
      if (!event.deltaY || Math.abs(event.deltaX || 0) > Math.abs(event.deltaY)) return
      if (notch || now - this.lastWheelTime > 250) {
        this.inputStopHeld = false
        this.wheelDelta = 0
      }
      this.lastWheelTime = now
      const pixels = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? experience.sizes.height : 1)
      if (Math.sign(this.wheelDelta) !== Math.sign(pixels)) this.wheelDelta = 0
      this.wheelDelta += pixels
      if (Math.abs(this.wheelDelta) >= 6 || notch) this.advance(Math.sign(pixels))
    }
    this.onKey = event => {
      if (!experience.ready || event.target.closest('button,a,input,textarea,select,summary,.scene-credits[open]')) return
      if (['ArrowDown', 'PageDown', ' ', 'ArrowUp', 'PageUp'].includes(event.key)) {
        event.preventDefault()
        if (event.repeat) return
        this.inputStopHeld = false
        this.advance(['ArrowUp', 'PageUp'].includes(event.key) ? -0.14 : 0.14)
      }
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
      if (event.pointerType === 'touch') {
        this.inputStopHeld = false
        this.touch = { id: event.pointerId, x: event.clientX, y: event.clientY }
      }
    }
    this.onTouchMove = event => {
      if (event.pointerType !== 'touch' || this.touch?.id !== event.pointerId) return
      const dy = this.touch.y - event.clientY
      const dx = this.touch.x - event.clientX
      if (!this.touch.axis) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 8) return
        this.touch.axis = Math.abs(dy) > Math.abs(dx) ? 'vertical' : 'horizontal'
      }
      if (this.touch.axis === 'vertical') {
        if (Math.abs(dy) < 8) return
        this.advance(Math.sign(dy))
      } else if (!(this.index === 4 && this.progress === 1) && this.beginInspection()) {
        this.experience.camera.applyOrbitRotation(dx * 0.004, 0)
      }
      this.touch.y = event.clientY; this.touch.x = event.clientX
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
    const direction = Math.sign(amount)
    if (!direction || (this.inputStopHeld && direction === this.inputDirection)) return
    this.inputStopHeld = true
    this.inputDirection = direction
    if (this.transitioning && !this.manual) {
      if (direction === Math.sign(this.targetProgress - this.progress)) return
      if (VISIT_STOPS.includes(this.progress)) {
        this.select(this.progress)
        return
      }
    }
    const next = direction > 0
      ? VISIT_STOPS.find(stop => stop > this.progress) ?? 1
      : VISIT_STOPS.findLast(stop => stop < this.progress) ?? 0
    this.select(next)
  }

  select(progress, manual = false) {
    if (!this.experience.ready) return
    const target = THREE.MathUtils.clamp(progress, 0, 1)
    if (target === this.targetProgress) {
      if (target === 0 && this.progress === 0) this.resetHome()
      return
    }
    const camera = this.experience.camera
    if (!this.route) {
      this.route = createJourneyPath(camera)
      const { targets, approachDirections, burstTargets, up } = this.route
      this.experience.world.planetCore.setShardRoute(targets.slice(0, 3), approachDirections.slice(0, 3), burstTargets, up)
      this.experience.world.instagram.setTarget(targets[3], approachDirections[3], up)
    } else {
      const stop = VISIT_STOPS.findIndex(value => Math.abs(value - this.progress) < 0.0001)
      if (stop >= 0) {
        const anchor = stop === 0 ? 0 : stop + 1
        this.route.positions[anchor].copy(camera.instance.position)
        this.route.ups[anchor].copy(camera.instance.up)
        refreshAsteroidArcs(this.route)
      }
    }
    const reversedRejoin = this.inspectionRejoin.active && Math.sign(target - this.progress) !== this.inspectionRejoin.direction
    if (this.inspecting || reversedRejoin) {
      journeyPose(this.route, this.progress, this.referenceCamera.position, this.referenceFocus, this.referenceCamera.up)
      this.referenceCamera.lookAt(this.referenceFocus)
      this.flight.apply(this.route, this.progress, this.referenceCamera, this.reducedMotion.matches)
      this.inspectionRejoin.capture(this.progress, target, camera.instance, this.referenceCamera, this.referenceFocus,
        this.inspecting ? camera.focus : this.inspectionRejoin.pivot)
      this.inspecting = false
    }
    this.targetProgress = target
    if (!this.transitioning || this.manual || manual) this.flight.velocity = 0
    this.manual = manual
    this.transitioning = true
    camera.isDragging = false
    camera.angularVelocity = { x: 0, y: 0 }
  }

  beginInspection() {
    if (!this.experience.ready || (this.transitioning && (!this.manual || this.progress !== this.targetProgress))) return false
    if (!this.route || this.inspecting) return true
    const camera = this.experience.camera
    const resting = VISIT_STOPS.some(stop => this.progress === stop)
    if (!resting) {
      // A pivot on the current sight line preserves both position and framing
      // when handing a paused, unfinished approach to the orbit controls.
      const centers = this.progress >= .38 ? this.route.targets : [this.lookTarget]
      const distance = Math.max(.1, Math.min(...centers.map(center => camera.instance.position.distanceTo(center))))
      camera.focus.set(0, 0, -1).applyQuaternion(camera.instance.quaternion).multiplyScalar(distance).add(camera.instance.position)
      camera.distance = camera.targetDistance = distance
      camera.orbitQuaternion.copy(camera.instance.quaternion)
    }
    this.inspecting = true
    this.transitioning = false
    this.experience.world.nebula.setReveal(1)
    this.experience.world.stars.setReveal(1)
    return true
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
    const camera = this.experience.camera
    this.route.targets.forEach((target, index) => this.route.positions[index + 2].copy(target)
      .addScaledVector(arrivalDirection(index, this.route.approachDirections[index], this.route.up), arrivalDistance(camera, index)))
    const stop = VISIT_STOPS.findIndex(value => Math.abs(value - this.progress) < 0.0001)
    if (stop > 0) {
      const distance = arrivalDistance(camera, stop - 1)
      camera.distance = distance
      camera.targetDistance = distance
      camera.updateCameraTransform()
      this.route.positions[stop + 1].copy(camera.instance.position)
      this.route.ups[stop + 1].copy(camera.instance.up)
    }
    refreshAsteroidArcs(this.route)
  }

  updateUI() {
    const p = this.progress
    this.index = p < 0.40 ? 0 : p < 0.60 ? 1 : p < 0.75 ? 2 : p < 0.90 ? 3 : 4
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
    const title = this.index === 4 ? 'INSTAGRAM / @cyr3s_com' : 'ASTEROID ' + number
    const stage = p < 0.001 ? 'HOME WORLD' : p < 0.40 ? 'THREE PLANET FRAGMENTS' : title
    if (this.status.textContent !== stage) this.status.textContent = stage
    const resting = VISIT_STOPS.some(stop => Math.abs(p - stop) < 0.0001)
    document.body.dataset.world = p < 0.001 ? 'home' : resting ? (this.index === 4 ? 'socials' : 'asteroid') : 'journey'
    document.body.dataset.worldTransition = resting ? 'complete' : 'active'
  }

  update() {
    if (!this.experience.ready || !this.route || document.hidden || !this.transitioning) return
    const dt = Math.min(this.experience.time.delta, 64) / 1000
    this.progress = this.manual ? this.targetProgress
      : advanceJourney(this.progress, this.targetProgress, dt, this.reducedMotion.matches, this.flight, this.route.travelTimes)
    const p = this.progress, camera = this.experience.camera, world = this.experience.world
    const stop = p === this.targetProgress ? VISIT_STOPS.indexOf(p) : -1
    const atHome = p === 0
    const reduced = this.reducedMotion.matches
    world.planetCore.group.visible = true
    world.planetCore.setFracture(reduced ? (p < 0.35 ? 0 : 1) : THREE.MathUtils.clamp(p / 0.38, 0, 1))
    const reducedIndex = p < 0.35 ? 0 : p < 0.60 ? 1 : p < 0.75 ? 2 : p < 0.90 ? 3 : 4
    journeyPose(this.route, reduced ? VISIT_STOPS[reducedIndex] : p, camera.instance.position, this.lookTarget, camera.instance.up)
    camera.instance.lookAt(this.lookTarget)
    this.flight.apply(this.route, reduced ? VISIT_STOPS[reducedIndex] : p, camera.instance, reduced)
    // A small reversible dolly just before each stop gives the braking a soft tail.
    if (!this.manual && !reduced) {
      const nearest = VISIT_STOPS.reduce((distance, value) =>
        value === 0 ? distance : Math.min(distance, Math.abs(p - value)), Infinity)
      if (nearest < 0.015) camera.instance.translateZ(-0.12 * Math.sin(Math.PI * nearest / 0.015) ** 2)
    }
    if (!reduced) this.inspectionRejoin.apply(p, camera.instance, this.lookTarget)
    else this.inspectionRejoin.active = false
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
      if (atHome) this.route = null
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


