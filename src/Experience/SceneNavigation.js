import * as THREE from 'three'
import { createJourneyPath, journeyPose, arrivalDistance, arrivalDirection, VISIT_STOPS } from './JourneyPath.js'
import JourneyFlight, { advanceJourney } from './JourneyFlight.js'
import { approachProgress, InspectionRejoin } from './JourneyInput.js'
import JourneyWarp from './World/JourneyWarp.js'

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
    this.lookTarget = new THREE.Vector3()
    this.flight = new JourneyFlight()
    this.warp = new JourneyWarp(experience)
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
      // Consume the trackpad/wheel tail at an object. Only a fresh gesture
      // may depart; never queue travel past the object being inspected.
      if (now - this.lastWheelTime > 250) this.inputStopHeld = false
      this.lastWheelTime = now
      const pixels = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? experience.sizes.height : 1)
      this.advance(THREE.MathUtils.clamp(pixels, -240, 240) / 3600)
    }
    this.onKey = event => {
      if (!experience.ready || event.target.closest('button,a,input,textarea,select,summary,.scene-credits[open]')) return
      if (['ArrowDown', 'PageDown', ' ', 'ArrowUp', 'PageUp'].includes(event.key)) {
        event.preventDefault()
        if (!event.repeat) this.inputStopHeld = false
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
      this.touch.y = event.clientY; this.touch.x = event.clientX
      if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 1) this.advance(dy / 1700)
      else if (!(this.index === 5 && this.progress === 1) && Math.abs(dx) > Math.abs(dy) && this.beginInspection()) this.experience.camera.applyOrbitRotation(dx * 0.004, 0)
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
    if (this.inputStopHeld || amount === 0) return
    const base = this.manual ? this.targetProgress : this.progress
    const next = this.reducedMotion.matches ? THREE.MathUtils.clamp(base + amount, 0, 1) : approachProgress(base, amount)
    // Catch a stop only when crossing it. Proximity snapping swallowed small
    // wheel/touch deltas while trying to leave HOME or an asteroid.
    const stops = amount > 0 ? VISIT_STOPS : [...VISIT_STOPS].reverse()
    const crossed = stops.find(stop => amount > 0
      ? stop > base && stop <= next
      : stop < base && stop >= next)
    this.select(crossed ?? next, true)
    if (crossed !== undefined) this.inputStopHeld = true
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
    this.warp.hide()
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
    // Wheel/touch input owns progress directly. Only an explicit chapter click
    // runs a timed flight; releasing the wheel leaves no animation backlog.
    this.progress = this.manual ? this.targetProgress
      : advanceJourney(this.progress, this.targetProgress, dt, this.reducedMotion.matches)
    const p = this.progress, camera = this.experience.camera, world = this.experience.world
    const stop = VISIT_STOPS.findIndex(value => Math.abs(p - value) < 0.0001 && this.targetProgress === value)
    const atHome = p === 0
    world.iceAsteroid.group.visible = p >= .8 && p < .97
    const reduced = this.reducedMotion.matches
    world.planetCore.group.visible = true
    world.planetCore.setFracture(reduced ? (p < 0.35 ? 0 : 1) : THREE.MathUtils.clamp(p / 0.38, 0, 1))
    const reducedIndex = p < 0.35 ? 0 : p < 0.60 ? 1 : p < 0.75 ? 2 : p < 0.85 ? 3 : p < 0.95 ? 4 : 5
    world.planetCore.setJourneyVisibility?.(reduced ? VISIT_STOPS[reducedIndex] : p)
    journeyPose(this.route, reduced ? VISIT_STOPS[reducedIndex] : p, camera.instance.position, this.lookTarget, camera.instance.up)
    camera.instance.lookAt(this.lookTarget)
    this.flight.apply(this.route, reduced ? VISIT_STOPS[reducedIndex] : p, camera.instance, reduced)
    if (!reduced) this.inspectionRejoin.apply(p, camera.instance, this.lookTarget)
    else this.inspectionRejoin.active = false
    const rush = this.warp.update(p, reduced)
    world.nebula.setReveal(1 - rush * .75)
    world.stars.setReveal(1 - rush * .7)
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
    this.warp.destroy()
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


