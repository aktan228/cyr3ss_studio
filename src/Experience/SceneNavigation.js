import * as THREE from 'three'
import { createJourneyPath, refreshAsteroidArcs, journeyPose, arrivalDistance, arrivalDirection, VISIT_STOPS } from './JourneyPath.js'
import JourneyFlight, { advanceJourney } from './JourneyFlight.js'
import { InspectionRejoin, enforceAsteroidClearance, touchAxis } from './JourneyInput.js'
import { BURST_IMPACT_PHASE } from './World/PlanetBurst.js'
import { frameShardCenters } from './World/ShardOutline.js'

const FRACTURE_END = 0.38
const IMPACT_DURATION = 0.25
const TOUCH_SCRUB_RATE = 32
const MIN_SCROLL_SPEED_SCALE = 1.65
const MAX_SCROLL_SPEED_SCALE = 3.25
const FLOW_THROUGH_REMAINING = 0.22
const TOUCH_SWIPE_THRESHOLD = 19
const WHEEL_TAIL_GAP_MS = 220

// Input controls cruise speed while a gesture is live. Release the cap
// gradually so a short pull always coasts to a real destination.
export class GestureDrive {
  reset() {
    this.pending = false
    this.age = Infinity
    this.gain = 1
  }

  constructor() { this.reset() }

  feed(pixels, seconds, height) {
    const rate = pixels / Math.max(.004, seconds) / Math.max(320, height)
    this.gain = .26 + .74 * THREE.MathUtils.smoothstep(rate, .06, 1.65)
    this.pending = true
  }

  advance(dt) {
    // The input describes the frame just sampled. Start the release clock
    // at its end and integrate subsequent frames at their midpoint.
    this.age = this.pending ? 0 : this.age + dt
    this.pending = false
    return this.gain + (1 - this.gain) * THREE.MathUtils.smootherstep(this.age - dt * .5, .11, .44)
  }
}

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
    this.lastSample = -Infinity
    this.drive = new GestureDrive()
    this.microDelta = 0
    this.lastMicroTime = -Infinity
    this.lastWheelDelta = 0
    this.wheelLockedDirection = 0
    this.flightSpeedScale = 1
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
    this.targetCamera = new THREE.PerspectiveCamera()
    this.targetFocus = new THREE.Vector3()
    this.midPosition = new THREE.Vector3()
    this.midFocus = new THREE.Vector3()
    this.midUp = new THREE.Vector3()
    this.inspecting = false
    this.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
    this.rail = document.querySelector('.world-route')
    this.steps = [...this.rail.querySelectorAll('.world-step')]
    this.hint = document.querySelector('#scroll-hint')
    this.status = document.querySelector('#world-status')
    this.onClick = event => {
      const button = event.target.closest('.world-step')
      if (!this.inputBlocked() && button && !button.disabled) this.select(Number(button.dataset.progress))
    }
    this.onHint = event => {
      if (this.inputBlocked()) return
      const target = this.resumeTarget ?? VISIT_STOPS.find(stop => stop > this.targetProgress) ?? VISIT_STOPS.at(-2)
      this.select(target)
      // Keyboard activation hides Resume. Keep Tab on a visible control.
      if (event?.detail === 0) this.steps[VISIT_STOPS.indexOf(target)]?.focus({ preventScroll: true })
    }
    this.onWheel = event => {
      if (this.inputBlocked() || event.ctrlKey || event.metaKey || event.defaultPrevented) return
      if (!event.deltaY || Math.abs(event.deltaX || 0) > Math.abs(event.deltaY)) return
      const now = event.timeStamp ?? performance.now()
      const newStream = now - this.lastSample > WHEEL_TAIL_GAP_MS
      this.lastSample = now
      const rawWheelDelta = Math.abs(event.wheelDeltaY ?? event.wheelDelta ?? 0)
      const notch = event.deltaMode === 1 || (event.deltaMode === 0
        && rawWheelDelta >= 120 && rawWheelDelta % 120 === 0
        && Math.abs(event.deltaY) >= 40)
      let absDelta = Math.abs(event.deltaY)
      const direction = Math.sign(event.deltaY)
      // Precision trackpads can send fractional pixels. Integrate a deliberate
      // slow pull, without letting a decaying tail trigger the next chapter.
      if (!notch && event.deltaMode === 0 && absDelta < 6) {
        if (now - this.lastMicroTime > 105 || Math.sign(this.microDelta) !== direction) {
          this.microDelta = 0
          this.microStart = newStream
        }
        this.microDelta += event.deltaY
        this.lastMicroTime = now
        if (Math.abs(this.microDelta) < 6) return
        absDelta = Math.abs(this.microDelta)
      }
      const start = this.microDelta ? this.microStart : newStream
      this.microDelta = 0
      const gap = now - this.lastWheelTime
      const prevDelta = this.lastWheelDelta
      this.lastWheelTime = now
      this.lastWheelDelta = absDelta
      const measuredSpeed = this.measureWheelSpeed(absDelta, gap, notch, rawWheelDelta, event.deltaMode)
      const freshIntent = notch || start || (absDelta > prevDelta * 1.4 && absDelta >= 12)
      const activeDir = this.transitioning ? Math.sign(this.targetProgress - this.progress) : 0
      if (!this.transitioning && this.wheelLockedDirection === direction && !freshIntent) return
      this.stepScroll(direction, measuredSpeed, activeDir === direction && freshIntent)
      if (notch || event.deltaMode !== 0) this.drive.reset()
      else if (this.transitioning && (freshIntent || activeDir !== direction || absDelta >= prevDelta * .95)) {
        this.drive.feed(absDelta, gap > WHEEL_TAIL_GAP_MS ? .032 : gap / 1000, experience.sizes.height)
      }
    }
    this.onKey = event => {
      if (this.inputBlocked() || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return
      if (event.key === 'Escape' && this.transitioning) {
        event.preventDefault()
        this.beginInspection()
        this.hint.focus?.({ preventScroll: true })
        return
      }
      if (event.target.closest('button,a,input,textarea,select,summary,[contenteditable]')) return
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        if (this.progress === 1) {
          if (experience.world.instagram.rotateByKey?.(event.key === 'ArrowLeft' ? -1 : 1)) event.preventDefault()
          return
        }
        if (!this.beginInspection()) return
        event.preventDefault()
        experience.camera.applyOrbitRotation(event.key === 'ArrowLeft' ? .11 : -.11, 0)
        return
      }
      if (['ArrowDown', 'PageDown', ' ', 'ArrowUp', 'PageUp'].includes(event.key)) {
        event.preventDefault()
        if (event.repeat) return
        this.inputStopHeld = false
        this.drive.reset()
        const previous = ['ArrowUp', 'PageUp'].includes(event.key)
        this.stepScroll(previous ? -1 : 1, MIN_SCROLL_SPEED_SCALE, true)
      }
      if (event.key === 'Home') { event.preventDefault(); this.select(0) }
      if (event.key === 'End') { event.preventDefault(); this.select(1) }
    }
    this.onRailKey = event => {
      const available = this.steps.filter(step => !step.disabled)
      const current = available.indexOf(document.activeElement)
      if (current < 0 || !['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
      event.preventDefault()
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? available.length - 1
        : THREE.MathUtils.clamp(current + (['ArrowDown', 'ArrowRight'].includes(event.key) ? 1 : -1), 0, available.length - 1)
      available[next].focus()
    }
    this.onTouchStart = event => {
      if (this.inputBlocked() || event.isPrimary === false) return
      if (event.pointerType === 'touch') {
        this.inputStopHeld = false
        experience.camera.setGrab?.(event.clientX, event.clientY)
        this.touch = {
          id: event.pointerId,
          x: event.clientX,
          y: event.clientY,
          anchorY: event.clientY,
          time: event.timeStamp ?? performance.now(),
          anchorTime: event.timeStamp ?? performance.now(),
          axis: null,
          triggeredDirection: 0,
        }
      }
    }
    this.onTouchMove = event => {
      if (event.pointerType !== 'touch' || this.touch?.id !== event.pointerId) return
      if (this.inputBlocked()) {
        this.onTouchEnd(event)
        return
      }
      const dy = this.touch.y - event.clientY
      const dx = this.touch.x - event.clientX
      if (!this.touch.axis) {
        this.touch.axis = touchAxis(dx, dy)
        if (!this.touch.axis) return
      }
      if (this.touch.axis === 'vertical') {
        const swipeDy = this.touch.anchorY - event.clientY
        const threshold = THREE.MathUtils.clamp(this.experience.sizes.height * .024, 15, TOUCH_SWIPE_THRESHOLD + 5)
        // Keep the full threshold for a reversal, but sample small movements
        // in the established direction so a slow drag stays in control.
        const continuing = this.touch.triggeredDirection === Math.sign(swipeDy)
        if (Math.abs(swipeDy) >= (continuing ? 4 : threshold)) {
          const dir = Math.sign(swipeDy)
          const now = event.timeStamp ?? performance.now()
          const dt = Math.max((now - this.touch.anchorTime) / 1000, .004)
          const pxPerSec = Math.abs(swipeDy) / dt * THREE.MathUtils.clamp(800 / experience.sizes.height, .8, 1.35)
          const swipeSpeed = THREE.MathUtils.lerp(
            MIN_SCROLL_SPEED_SCALE,
            MAX_SCROLL_SPEED_SCALE,
            THREE.MathUtils.smoothstep(pxPerSec, 260, 1600),
          )
          if (dir !== this.touch.triggeredDirection) {
            this.stepScroll(dir, swipeSpeed, true)
            this.touch.triggeredDirection = dir
          }
          this.touch.anchorY = event.clientY
          this.touch.anchorTime = now
          if (this.transitioning) this.drive.feed(Math.abs(swipeDy), dt, experience.sizes.height)
        }
      } else if (this.progress !== 1 && this.beginInspection()) {
        const { camera } = this.experience
        const now = event.timeStamp ?? performance.now()
        camera.isDragging = true
        this.experience.canvas.classList?.add('is-orbiting')
        if (camera.dragBy) camera.dragBy(dx, dy * .42, now - this.touch.time, true)
        else camera.applyOrbitRotation(dx * .004, 0)
        this.touch.time = now
      }
      this.touch.y = event.clientY
      this.touch.x = event.clientX
    }
    this.onTouchEnd = event => {
      if (!this.touch || (event?.pointerId !== undefined && this.touch.id !== event.pointerId)) return
      if (this.touch.axis === 'horizontal') {
        const camera = this.experience.camera
        camera.endDrag?.(event?.type !== 'pointerup', (event?.timeStamp ?? this.touch.time) - this.touch.time)
        camera.isDragging = false
      }
      this.touch = null
    }
    this.rail.addEventListener('click', this.onClick)
    this.rail.addEventListener('keydown', this.onRailKey)
    this.hint.addEventListener('click', this.onHint)
    window.addEventListener('wheel', this.onWheel, { passive: true })
    window.addEventListener('keydown', this.onKey)
    experience.canvas.addEventListener('pointerdown', this.onTouchStart, { passive: true })
    window.addEventListener('pointermove', this.onTouchMove, { passive: true })
    window.addEventListener('pointerup', this.onTouchEnd, { passive: true })
    window.addEventListener('pointercancel', this.onTouchEnd, { passive: true })
    window.addEventListener('blur', this.onTouchEnd)
    this.updateUI()
  }

  inputBlocked() {
    const { ready, contactPanel, explorePanel } = this.experience
    return !ready || document.hidden || contactPanel?.isOpen || explorePanel?.isOpen
  }

  measureWheelSpeed(absDelta, gap, notch, rawWheelDelta, deltaMode) {
    let force = 0
    if (notch) {
      const notches = deltaMode === 1 ? Math.max(1, Math.round(absDelta / 3)) : Math.max(1, Math.round(rawWheelDelta / 120))
      const cadence = gap < WHEEL_TAIL_GAP_MS ? THREE.MathUtils.smoothstep(WHEEL_TAIL_GAP_MS - gap, 0, 175) : 0
      force = THREE.MathUtils.clamp(cadence * 0.8 + (notches - 1) * 0.45, 0, 1)
    } else {
      const px = deltaMode === 2 ? absDelta * this.experience.sizes.height : absDelta
      const deltaBoost = THREE.MathUtils.smoothstep(px, 25, 220)
      const pxPerSec = px / Math.max(gap, 12) * 1000
      const velBoost = THREE.MathUtils.smoothstep(pxPerSec, 650, 4200)
      force = Math.max(deltaBoost, velBoost)
    }
    return THREE.MathUtils.lerp(MIN_SCROLL_SPEED_SCALE, MAX_SCROLL_SPEED_SCALE, force)
  }

  stepScroll(direction, speedScale = MIN_SCROLL_SPEED_SCALE, allowFlowThrough = false) {
    const dir = Math.sign(direction)
    if (!dir || !this.experience.ready) return false
    const speed = THREE.MathUtils.clamp(speedScale, MIN_SCROLL_SPEED_SCALE, MAX_SCROLL_SPEED_SCALE)
    const activeDir = this.transitioning ? Math.sign(this.targetProgress - this.progress) : 0
    if (activeDir === dir) {
      this.flightSpeedScale = Math.max(this.flightSpeedScale, speed)
      if (allowFlowThrough) {
        const targetIdx = VISIT_STOPS.indexOf(this.targetProgress)
        const prevIdx = targetIdx - dir
        const nextIdx = targetIdx + dir
        if (targetIdx >= 0 && prevIdx >= 0 && prevIdx < VISIT_STOPS.length && nextIdx >= 0 && nextIdx < VISIT_STOPS.length) {
          const legSpan = Math.abs(VISIT_STOPS[targetIdx] - VISIT_STOPS[prevIdx])
          const remaining = Math.abs(this.targetProgress - this.progress)
          if (legSpan > 0 && remaining / legSpan <= FLOW_THROUGH_REMAINING) {
            this.inputDirection = dir
            this.wheelLockedDirection = dir
            this.select(VISIT_STOPS[nextIdx], false, false, Math.max(this.flightSpeedScale, speed))
            return true
          }
        }
      }
      return false
    }
    const target = dir > 0
      ? VISIT_STOPS.find(stop => stop > this.progress + 1e-6)
      : VISIT_STOPS.findLast(stop => stop < this.progress - 1e-6)
    if (activeDir === -dir && VISIT_STOPS.includes(this.progress)) {
      // Two opposite notches may arrive before a single animation frame.
      this.targetProgress = this.progress
      this.transitioning = false
      this.wheelLockedDirection = 0
      this.flight.velocity = 0
      this.scrubVelocity = 0
      this.scrubbing = false
      this.inspectionRejoin.active = false
      if (!this.progress) this.route = null
      this.updateUI()
      return true
    }
    if (target === undefined) return false
    this.inputDirection = dir
    this.wheelLockedDirection = dir
    this.select(target, false, false, speed)
    return true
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

  select(progress, manual = false, scrub = false, speedScale = 1) {
    if (!this.experience.ready) return
    this.drive.reset()
    const target = THREE.MathUtils.clamp(progress, 0, 1)
    if (target === this.targetProgress && (!this.transitioning || scrub === this.scrubbing)) {
      if (!this.transitioning && !manual) this.recenterStop()
      return
    }
    this.flightSpeedScale = speedScale
    this.resumeTarget = null
    const camera = this.experience.camera
    if (camera.recenter && this.route) this.inspecting = true
    camera.recenter = null
    camera.endDrag?.(true)
    if (!this.route) {
      this.route = createJourneyPath(camera)
      const { targets, approachDirections, burstTargets, up } = this.route
      const core = this.experience.world.planetCore
      core.setShardRoute(frameShardCenters(core, this.route), approachDirections.slice(0, 3), burstTargets, up)
      this.experience.world.instagram.setTarget(targets[3], approachDirections[3], up)
    }
    const reversedRejoin = this.inspectionRejoin.active && Math.sign(target - this.progress) !== this.inspectionRejoin.direction
    if (this.inspecting || reversedRejoin) {
      journeyPose(this.route, this.progress, this.referenceCamera.position, this.referenceFocus, this.referenceCamera.up)
      this.referenceCamera.lookAt(this.referenceFocus)
      this.flight.apply(this.route, this.progress, this.referenceCamera, this.reducedMotion.matches)
      const dir = Math.sign(target - this.progress)
      const endStop = dir > 0
        ? (VISIT_STOPS.find(stop => stop > this.progress) ?? target)
        : (VISIT_STOPS.findLast(stop => stop < this.progress) ?? target)
      journeyPose(this.route, endStop, this.targetCamera.position, this.targetFocus, this.targetCamera.up)
      this.targetCamera.lookAt(this.targetFocus)
      this.flight.apply(this.route, endStop, this.targetCamera, this.reducedMotion.matches)
      const midProgress = endStop === 0 ? Math.min(this.progress, 0.38) : (this.progress + endStop) * 0.5
      journeyPose(this.route, midProgress, this.midPosition, this.midFocus, this.midUp)
      this.inspectionRejoin.capture(this.progress, target, camera.instance, this.referenceCamera, this.referenceFocus,
        this.inspecting ? camera.focus : this.inspectionRejoin.pivot, this.targetCamera.position,
        this.targetCamera.quaternion, this.midPosition, this.route.targets)
      this.inspectionRejoin.elapsed = 0
      this.inspectionRejoin.duration = .45 + .8 * camera.instance.quaternion.angleTo(this.referenceCamera.quaternion) / Math.PI
      // A pause or modal with no orbit needs no replacement path.
      if (camera.instance.position.distanceToSquared(this.referenceCamera.position) < 1e-10
        && camera.instance.quaternion.angleTo(this.referenceCamera.quaternion) < 1e-6) {
        this.inspectionRejoin.active = false
      }
      this.inspecting = false
    }
    this.targetProgress = target
    if (!this.transitioning || !this.scrubbing || !scrub) this.scrubVelocity = 0
    this.scrubbing = scrub
    if (!this.transitioning || this.manual || manual) this.flight.velocity = 0
    this.manual = manual
    this.transitioning = true
    this.updateUI()
    camera.isDragging = false
    camera.angularVelocity.x = camera.angularVelocity.y = 0
  }

  beginInspection() {
    if (!this.experience.ready) return false
    if (!this.route || this.inspecting) return true
    if (this.transitioning || !VISIT_STOPS.includes(this.progress)) {
      this.resumeTarget = this.targetProgress !== this.progress && VISIT_STOPS.includes(this.targetProgress)
        ? this.targetProgress : VISIT_STOPS.find(stop => stop > this.progress)
      this.parkCamera()
    }
    this.targetProgress = this.progress
    this.scrubbing = false
    this.scrubVelocity = this.flight.velocity = 0
    this.wheelLockedDirection = 0
    this.inspectionRejoin.active = false
    this.inspecting = true
    this.transitioning = false
    this.updateUI()
    return true
  }

  parkCamera() {
    // Preserve the current view when an unfinished approach pauses.
    const camera = this.experience.camera
    const centers = this.progress >= FRACTURE_END ? this.route.targets : [this.lookTarget]
    let distance = Infinity
    for (const center of centers) distance = Math.min(distance, camera.instance.position.distanceTo(center))
    distance = Math.max(.1, distance)
    camera.focus.set(0, 0, -1).applyQuaternion(camera.instance.quaternion).multiplyScalar(distance).add(camera.instance.position)
    camera.distance = camera.targetDistance = distance
    camera.orbitQuaternion.copy(camera.instance.quaternion)
  }

  recenterStop() {
    const camera = this.experience.camera
    const stop = VISIT_STOPS.indexOf(this.progress)
    if (stop < 0 || !camera.returnTo) return
    if (!stop) {
      camera.returnTo(camera.homeQuaternion, this.reducedMotion.matches)
    } else {
      if (!this.route) return
      const view = this.referenceCamera
      journeyPose(this.route, this.progress, view.position, this.referenceFocus, view.up)
      view.lookAt(this.referenceFocus)
      camera.returnTo(view.quaternion, this.reducedMotion.matches)
    }
    this.inspecting = false
  }

  resize() {
    const route = this.route
    if (!route) return
    const { camera, intro, world } = this.experience
    route.aspect = camera.instance.aspect
    route.homeDistance = intro.homeDistance?.() ?? route.homeDistance
    route.start.copy(route.direction).multiplyScalar(route.homeDistance)
    route.positions[1].copy(route.start)
    // Reframe the installation as well as the camera. A desktop-to-portrait
    // rotation needs a taller flight column for the perpendicular dive.
    route.targets[3].copy(route.targets[2]).addScaledVector(route.approachDirections[3], -25)
      .addScaledVector(route.up, -(arrivalDistance(camera) * 1.52 + 2))
    route.focuses[5].copy(route.targets[3])
    world.instagram.setTarget(route.targets[3], route.approachDirections[3], route.up)
    route.targets.forEach((target, i) => route.positions[i + 2].copy(target)
      .addScaledVector(arrivalDirection(i, route.approachDirections[i]), arrivalDistance(camera, i)))
    refreshAsteroidArcs(route)
    const stop = VISIT_STOPS.indexOf(this.progress)
    if (stop >= 0 && !this.transitioning) {
      if (stop > 0) camera.focus.copy(route.targets[stop - 1])
      camera.distance = camera.targetDistance = stop ? arrivalDistance(camera, stop - 1) : route.homeDistance
      camera.updateCameraTransform()
    } else if (this.transitioning && !this.reducedMotion.matches && this.targetProgress !== this.progress) {
      // Rebuild from the view on screen after a resize, even on a canonical
      // leg. Otherwise the next tick starts from the resized path in one jump.
      const target = this.targetProgress
      const velocity = this.flight.velocity
      const scrubVelocity = this.scrubVelocity
      const wasScrubbing = this.scrubbing
      this.beginInspection()
      this.select(target, this.manual, wasScrubbing, this.flightSpeedScale)
      this.flight.velocity = velocity
      this.scrubVelocity = scrubVelocity
    }
  }

  updateUI() {
    const p = this.progress
    this.index = p < 0.40 ? 0 : p < 0.60 ? 1 : p < 0.75 ? 2 : p < 0.90 ? 3 : 4
    if (this.displayedIndex !== this.index) {
      this.steps[this.displayedIndex]?.removeAttribute('aria-current')
      this.steps[this.index].setAttribute('aria-current', 'step')
      this.displayedIndex = this.index
    }
    let segment = 0
    while (segment < VISIT_STOPS.length - 2 && p > VISIT_STOPS[segment + 1]) segment++
    const fraction = (p - VISIT_STOPS[segment]) / (VISIT_STOPS[segment + 1] - VISIT_STOPS[segment])
    const progress = (segment + fraction) / (this.steps.length - 1)
    if (progress !== this.railProgress) {
      this.rail.style.setProperty('--route-progress', progress)
      const sign = progress < this.railProgress ? -1 : 1
      if (sign !== this.railSign) this.rail.style.setProperty('--route-sign', sign)
      this.railSign = sign
      this.railProgress = progress
    }
    const resting = VISIT_STOPS.includes(p) && p === this.targetProgress
    const pausedAtDeparture = this.inspecting && this.resumeTarget != null
    const world = resting && !pausedAtDeparture ? (p === 0 ? 'home' : p === 1 ? 'socials' : 'asteroid')
      : this.inspecting ? 'paused' : 'journey'
    // Quantise the accent so slow tails do not invalidate styles every frame.
    const speed = world === 'journey' && !this.reducedMotion.matches
      ? Math.round(12 * THREE.MathUtils.smoothstep(Math.abs(this.flight.velocity), .12, 2.35)) : 0
    if (speed !== this.hudSpeed) {
      this.rail.style.setProperty('--travel-speed', speed / 12)
      this.hudSpeed = speed
    }
    if (world !== this.displayedWorld) {
      document.body.dataset.world = world
      document.body.dataset.worldTransition = world === 'paused' ? 'paused' : resting ? 'complete' : 'active'
      this.hint.setAttribute('aria-label', world === 'paused' ? 'Resume flight' : 'Go to the next chapter')
      this.displayedWorld = world
    }
    if (resting) {
      const title = p === 0 ? 'HOME' : p === 1 ? 'INSTAGRAM / @cyr3s_com' : 'ASTEROID 0' + this.index
      if (this.status.textContent !== title) this.status.textContent = title
    }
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
        : advanceJourney(this.progress, this.targetProgress, dt, this.reducedMotion.matches,
          this.flight, this.route.travelTimes, this.flightSpeedScale, this.drive.advance(dt))
      // A drag just before landing may leave only a fraction of a frame of
      // travel. Give the return from orbit enough time to unwind smoothly.
      const join = this.inspectionRejoin
      if (join.active && !this.manual && !this.reducedMotion.matches) {
        join.elapsed += dt
        if (join.elapsed < join.duration) {
          const allowed = join.span * join.elapsed / join.duration
          if ((this.progress - join.start) * join.direction > allowed) {
            this.progress = join.start + allowed * join.direction
          }
        }
      }
    }
    const p = this.progress, camera = this.experience.camera, world = this.experience.world
    const stop = p === this.targetProgress ? VISIT_STOPS.indexOf(p) : -1
    const atHome = p === 0
    const reduced = this.reducedMotion.matches
    world.planetCore.group.visible = true
    const fracture = THREE.MathUtils.clamp(p / FRACTURE_END, 0, 1)
    const nextFracture = reduced ? (p < 0.35 ? 0 : 1) : fracture
    // All later legs use the same fully separated solids. Their idle transforms
    // still advance in PlanetCore.update, independently of the burst timeline.
    if (nextFracture !== 1 || world.planetCore.fractureProgress !== 1) {
      world.planetCore.setFracture(nextFracture)
    }
    if (fracture < 0.38) this.impactArmed = true
    if (this.impactArmed && fracture >= BURST_IMPACT_PHASE) {
      this.impactArmed = false
      if (!reduced && fracture < 0.66) this.impactElapsed = 0
    }
    const reducedIndex = p < 0.35 ? 0 : p < 0.60 ? 1 : p < 0.75 ? 2 : p < 0.90 ? 3 : 4
    journeyPose(this.route, reduced ? VISIT_STOPS[reducedIndex] : p, camera.instance.position, this.lookTarget, camera.instance.up)
    camera.instance.lookAt(this.lookTarget)
    this.flight.updateLens(dt, reduced || stop >= 0)
    this.flight.apply(this.route, reduced ? VISIT_STOPS[reducedIndex] : p, camera.instance, reduced)
    if (!reduced) {
      this.inspectionRejoin.apply(p, camera.instance, this.lookTarget)
      if (p >= FRACTURE_END) enforceAsteroidClearance(camera.instance, this.route.targets, this.route.up)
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
      this.inspecting = false
      this.inspectionRejoin.active = false
      if (atHome) camera.focus.set(0, 0, 0)
      else camera.focus.copy(this.route.targets[stop - 1])
      camera.distance = atHome ? this.route.homeDistance : camera.instance.position.distanceTo(camera.focus)
      camera.targetDistance = camera.distance
      camera.orbitQuaternion.copy(camera.instance.quaternion)
      camera.updateCameraTransform()
      if (atHome) this.route = null
    } else if (p === this.targetProgress) {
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
    const kick = THREE.MathUtils.smoothstep(phase, 0, .3) * (1 - THREE.MathUtils.smoothstep(phase, .16, 1))
    this.burstImpact = kick
    const camera = this.experience.camera.instance
    this.burstCameraOffset.set(.008 * Math.sin(phase * 8), -.012, .074).multiplyScalar(kick).applyQuaternion(camera.quaternion)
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
    window.removeEventListener('blur', this.onTouchEnd)
  }
}


