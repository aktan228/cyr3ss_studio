import * as THREE from 'three'
import { createJourneyPath, refreshAsteroidArcs, journeyPose, arrivalDistance, arrivalDirection, VISIT_STOPS } from './JourneyPath.js'
import JourneyFlight, { advanceJourney } from './JourneyFlight.js'
import { InspectionRejoin } from './JourneyInput.js'
import { BURST_IMPACT_PHASE } from './World/PlanetBurst.js'

const FRACTURE_END = 0.38
const IMPACT_DURATION = 0.25
const TOUCH_SCRUB_RATE = 32
const FAST_WHEEL_RATE = 26
const SLOW_WHEEL_RATE = 10.5
const WHEEL_NOTCH_RATE = 9
const WHEEL_GESTURE_GAP_MS = 250
const WHEEL_NOTCH_FRACTION = 1 / 6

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
    this.scrubbing = false
    this.scrubVelocity = 0
    this.scrubRate = TOUCH_SCRUB_RATE
    this.impactElapsed = IMPACT_DURATION
    this.impactArmed = true
    this.burstImpact = 0
    this.burstCameraOffset = new THREE.Vector3()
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
      const rawWheelDelta = Math.abs(event.wheelDeltaY ?? event.wheelDelta ?? 0)
      const notch = event.deltaMode === 1 || (event.deltaMode === 0
        && rawWheelDelta >= 120 && rawWheelDelta % 120 === 0
        && Math.abs(event.deltaY) >= 40)
      if (!event.deltaY || Math.abs(event.deltaX || 0) > Math.abs(event.deltaY)) return
      const gap = now - this.lastWheelTime
      if (notch || gap > WHEEL_GESTURE_GAP_MS) {
        this.inputStopHeld = false
      }
      this.lastWheelTime = now
      const pixels = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? experience.sizes.height : 1)
      const reversing = this.inputDirection !== 0 && Math.sign(pixels) !== this.inputDirection
      // Each notch adds a small distance to the running glide. Keep the same
      // response while clicks accumulate, so cadence doesn't re-tune the spring.
      if (notch) {
        const notches = event.deltaMode === 1 ? 1 : Math.min(3, Math.round(rawWheelDelta / 120))
        this.advance(Math.sign(pixels) * WHEEL_NOTCH_FRACTION * notches, reversing ? FAST_WHEEL_RATE : WHEEL_NOTCH_RATE)
        return
      }
      const rate = reversing ? FAST_WHEEL_RATE : THREE.MathUtils.lerp(FAST_WHEEL_RATE, SLOW_WHEEL_RATE,
        THREE.MathUtils.smoothstep(gap, 45, WHEEL_GESTURE_GAP_MS))
      this.advance(THREE.MathUtils.clamp(pixels / 500, -0.35, 0.35), rate)
    }
    this.onKey = event => {
      if (!experience.ready || event.target.closest('button,a,input,textarea,select,summary,.scene-credits[open]')) return
      if (['ArrowDown', 'PageDown', ' ', 'ArrowUp', 'PageUp'].includes(event.key)) {
        event.preventDefault()
        if (event.repeat) return
        this.inputStopHeld = false
        const previous = ['ArrowUp', 'PageUp'].includes(event.key)
        this.select(previous ? VISIT_STOPS.findLast(stop => stop < this.progress) ?? 0
          : VISIT_STOPS.find(stop => stop > this.progress) ?? 1)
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
        this.advance(dy / Math.max(360, experience.sizes.height * 0.85))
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

  advance(amount, rate = TOUCH_SCRUB_RATE) {
    const direction = Math.sign(amount)
    if (!direction || (this.inputStopHeld && direction === this.inputDirection)) return
    this.scrubRate = rate
    const continuing = this.scrubbing && this.transitioning && direction === this.inputDirection
    const base = continuing ? this.targetProgress : this.progress
    const searchFrom = continuing ? base : this.progress
    const end = direction > 0 ? VISIT_STOPS.findIndex(stop => stop > searchFrom + 1e-9)
      : VISIT_STOPS.findLastIndex(stop => stop < searchFrom - 1e-9)
    this.inputDirection = direction
    this.inputStopHeld = false
    if (end < 0) {
      if (this.transitioning && !continuing) this.select(this.progress, true, true)
      return
    }
    const boundary = VISIT_STOPS[end]
    const span = Math.abs(boundary - VISIT_STOPS[end - direction])
    const remaining = Math.abs(boundary - base)
    this.inputStopHeld = Math.abs(amount) * span >= remaining - 1e-9
    this.select(this.inputStopHeld ? boundary : base + amount * span, true, true)
  }

  select(progress, manual = false, scrub = false) {
    if (!this.experience.ready) return
    const target = THREE.MathUtils.clamp(progress, 0, 1)
    if (target === this.targetProgress && (!this.transitioning || scrub === this.scrubbing)) {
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
      const stop = this.transitioning ? -1 : VISIT_STOPS.indexOf(this.progress)
      if (stop >= 0 && !this.inspecting) {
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
    if (!this.transitioning || !this.scrubbing || !scrub) this.scrubVelocity = 0
    this.scrubbing = scrub
    if (!this.transitioning || this.manual || manual) this.flight.velocity = 0
    this.manual = manual
    this.transitioning = true
    camera.isDragging = false
    camera.angularVelocity = { x: 0, y: 0 }
  }

  beginInspection() {
    if (!this.experience.ready || (this.transitioning && (!this.manual || this.progress !== this.targetProgress))) return false
    if (!this.route || this.inspecting) return true
    const resting = VISIT_STOPS.some(stop => this.progress === stop)
    if (!resting) this.parkCamera()
    this.inspecting = true
    this.transitioning = false
    return true
  }

  parkCamera() {
    // Preserve the current view when an unfinished approach pauses.
    const camera = this.experience.camera
    const centers = this.progress >= FRACTURE_END ? this.route.targets : [this.lookTarget]
    const distance = Math.max(.1, Math.min(...centers.map(center => camera.instance.position.distanceTo(center))))
    camera.focus.set(0, 0, -1).applyQuaternion(camera.instance.quaternion).multiplyScalar(distance).add(camera.instance.position)
    camera.distance = camera.targetDistance = distance
    camera.orbitQuaternion.copy(camera.instance.quaternion)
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
    if (this.scrubbing && !this.reducedMotion.matches) {
      // Exact critically damped spring. Retargeting preserves the current velocity.
      const offset = this.progress - this.targetProgress
      const rate = this.scrubRate
      const slope = this.scrubVelocity + rate * offset
      const decay = Math.exp(-rate * dt)
      const nextOffset = (offset + slope * dt) * decay
      this.scrubVelocity = (this.scrubVelocity - rate * slope * dt) * decay
      if (offset * nextOffset <= 0 || (Math.abs(nextOffset) < 0.0003 && Math.abs(this.scrubVelocity) < 0.006)) {
        this.progress = this.targetProgress
        this.scrubVelocity = 0
      } else {
        this.progress = THREE.MathUtils.clamp(this.targetProgress + nextOffset, 0, 1)
      }
    } else {
      this.progress = this.manual ? this.targetProgress
        : advanceJourney(this.progress, this.targetProgress, dt, this.reducedMotion.matches, this.flight, this.route.travelTimes)
    }
    const p = this.progress, camera = this.experience.camera, world = this.experience.world
    const stop = p === this.targetProgress ? VISIT_STOPS.indexOf(p) : -1
    const atHome = p === 0
    const reduced = this.reducedMotion.matches
    world.planetCore.group.visible = true
    const fracture = THREE.MathUtils.clamp(p / FRACTURE_END, 0, 1)
    world.planetCore.setFracture(reduced ? (p < 0.35 ? 0 : 1) : fracture)
    if (fracture < 0.38) this.impactArmed = true
    if (this.impactArmed && fracture >= BURST_IMPACT_PHASE) {
      this.impactArmed = false
      if (!reduced && fracture < 0.66) this.impactElapsed = 0
    }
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
    if (!reduced) {
      const push = THREE.MathUtils.smootherstep(fracture, 0, .23) * (1 - THREE.MathUtils.smootherstep(fracture, .25, .53))
      camera.instance.translateZ(-.18 * push)
      this.inspectionRejoin.apply(p, camera.instance, this.lookTarget)
    }
    else this.inspectionRejoin.active = false
    const backdropPhase = p / FRACTURE_END
    const dim = reduced ? 0 : THREE.MathUtils.smootherstep(backdropPhase, 0, 0.40)
      * (1 - THREE.MathUtils.smootherstep(backdropPhase, 0.49, 1.40))
    world.nebula.setReveal(1 - 0.68 * dim)
    world.stars.setReveal(1 - 0.45 * dim)
    this.updateUI()
    if (stop >= 0) {
      this.transitioning = false
      camera.focus.copy(atHome ? new THREE.Vector3() : this.route.targets[stop - 1])
      camera.distance = atHome ? this.route.homeDistance : camera.instance.position.distanceTo(camera.focus)
      camera.targetDistance = camera.distance
      camera.orbitQuaternion.copy(camera.instance.quaternion)
      camera.updateCameraTransform()
      if (atHome) this.route = null
    } else if (this.scrubbing && p === this.targetProgress) {
      this.parkCamera()
      this.transitioning = false
    }
  }

  applyBurstCamera() {
    this.burstImpact = 0
    this.burstCameraOffset.set(0, 0, 0)
    if (this.reducedMotion.matches) this.impactElapsed = IMPACT_DURATION
    if (document.hidden || this.impactElapsed >= IMPACT_DURATION) return

    this.impactElapsed = Math.min(IMPACT_DURATION, this.impactElapsed + this.experience.time.delta / 1000)
    const phase = this.impactElapsed / IMPACT_DURATION
    const tail = (1 - phase) ** 2
    const kick = THREE.MathUtils.smoothstep(phase, 0, 0.10) * tail
    this.burstImpact = kick
    const camera = this.experience.camera.instance
    this.burstCameraOffset.set(Math.sin(phase * 15) * 0.12 * tail,
      Math.sin(phase * 20) * 0.075 * tail, 0.44 * kick).multiplyScalar(.35).applyQuaternion(camera.quaternion)
    camera.position.add(this.burstCameraOffset)
    camera.updateMatrixWorld()
  }

  restoreBurstCamera() {
    if (this.burstCameraOffset.lengthSq() === 0) return
    const camera = this.experience.camera.instance
    camera.position.sub(this.burstCameraOffset)
    camera.updateMatrixWorld()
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


