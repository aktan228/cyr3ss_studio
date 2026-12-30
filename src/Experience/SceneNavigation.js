import * as THREE from 'three'
import { Config } from './Config.js'
import { createJourneyPath, refreshAsteroidArcs, journeyPose, buildDynamicStatueArrival, arrivalDistance, arrivalDirection, VISIT_STOPS, PATH_STOPS } from './JourneyPath.js'
import JourneyFlight, { advanceJourney } from './JourneyFlight.js'
import { InspectionRejoin, enforceAsteroidClearance, touchAxis } from './JourneyInput.js'
import { BURST_IMPACT_PHASE } from './World/PlanetBurst.js'

const FRACTURE_END = 0.38
const IMPACT_DURATION = 0.25
const TOUCH_SCRUB_RATE = 32
const MIN_SCROLL_SPEED_SCALE = 1.65
const MAX_SCROLL_SPEED_SCALE = 3.25
const FLOW_THROUGH_REMAINING = 0.22
const TOUCH_SWIPE_THRESHOLD = 24
const WHEEL_TAIL_GAP_MS = 220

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
    this.portalUnlocked = false
    this.planetAssembled = true
    this.portal = {
      active: false,
      t: 0,
      target: 0,
      velocity: 0,
      motion: { velocity: 0 },
      speedScale: MIN_SCROLL_SPEED_SCALE,
      reassemble: false,
      showInstagram: false,
      startYaw: 0,
      targetYaw: 0,
      homeQuat: new THREE.Quaternion(),
      homeUp: new THREE.Vector3(),
      homeDistance: Config.camera.position.z,
    }
    this.portalDir = new THREE.Vector3()
    this.portalFar = new THREE.Vector3()
    this.portalNear = new THREE.Vector3()
    this.portalLook = new THREE.Vector3()
    this.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
    this.rail = document.querySelector('.world-route')
    this.steps = [...this.rail.querySelectorAll('.world-step')]
    this.hint = document.querySelector('#scroll-hint')
    this.status = document.querySelector('#world-status')
    this.onClick = event => {
      const button = event.target.closest('.world-step')
      if (button && !button.disabled) this.select(Number(button.dataset.progress))
    }
    this.onHint = () => {
      if (this.portal.active) return
      if (this.progress >= 0.999) {
        this.startPortal(1, MIN_SCROLL_SPEED_SCALE)
        return
      }
      this.select(VISIT_STOPS.find(stop => stop > this.targetProgress + 0.001) ?? VISIT_STOPS.at(-2))
    }
    this.onWheel = event => {
      if (!experience.ready || event.ctrlKey || event.target.closest('.scene-credits[open]')) return
      if (!event.deltaY || Math.abs(event.deltaX || 0) > Math.abs(event.deltaY)) return
      const now = event.timeStamp ?? performance.now()
      const rawWheelDelta = Math.abs(event.wheelDeltaY ?? event.wheelDelta ?? 0)
      const notch = event.deltaMode === 1 || (event.deltaMode === 0
        && rawWheelDelta >= 120 && rawWheelDelta % 120 === 0
        && Math.abs(event.deltaY) >= 40)
      const absDelta = Math.abs(event.deltaY)
      if (!notch && event.deltaMode === 0 && absDelta < 4) return
      const direction = Math.sign(event.deltaY)
      const gap = now - this.lastWheelTime
      const prevDelta = this.lastWheelDelta
      this.lastWheelTime = now
      this.lastWheelDelta = absDelta
      const measuredSpeed = this.measureWheelSpeed(absDelta, gap, notch, rawWheelDelta, event.deltaMode)
      const freshIntent = notch || gap > WHEEL_TAIL_GAP_MS || (absDelta > prevDelta * 1.4 && absDelta >= 12)
      if (this.portal.active) {
        this.stepScroll(direction, measuredSpeed, freshIntent)
        return
      }
      const activeDir = this.transitioning ? Math.sign(this.targetProgress - this.progress) : 0
      if (activeDir === direction) {
        this.stepScroll(direction, measuredSpeed, freshIntent)
        return
      }
      if (!this.transitioning && this.wheelLockedDirection === direction && !freshIntent) return
      this.stepScroll(direction, measuredSpeed, false)
    }
    this.onKey = event => {
      if (!experience.ready || event.target.closest('button,a,input,textarea,select,summary,.scene-credits[open]')) return
      if (['ArrowDown', 'PageDown', ' ', 'ArrowUp', 'PageUp'].includes(event.key)) {
        event.preventDefault()
        if (event.repeat) return
        this.inputStopHeld = false
        const previous = ['ArrowUp', 'PageUp'].includes(event.key)
        if (this.portal.active) {
          this.stepScroll(previous ? -1 : 1, MIN_SCROLL_SPEED_SCALE, false)
          return
        }
        if (!previous && this.progress >= 0.999) {
          this.startPortal(1, MIN_SCROLL_SPEED_SCALE)
          return
        }
        if (previous && this.progress <= 0.001) {
          if (this.portalUnlocked) this.startPortal(0, MIN_SCROLL_SPEED_SCALE)
          return
        }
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
        this.touch = {
          id: event.pointerId,
          x: event.clientX,
          y: event.clientY,
          anchorY: event.clientY,
          anchorTime: event.timeStamp ?? performance.now(),
          axis: null,
          triggeredDirection: 0,
        }
      }
    }
    this.onTouchMove = event => {
      if (event.pointerType !== 'touch' || this.touch?.id !== event.pointerId) return
      const dy = this.touch.y - event.clientY
      const dx = this.touch.x - event.clientX
      if (!this.touch.axis) {
        this.touch.axis = touchAxis(dx, dy)
        if (!this.touch.axis) return
      }
      if (this.touch.axis === 'vertical') {
        const swipeDy = this.touch.anchorY - event.clientY
        if (Math.abs(swipeDy) >= TOUCH_SWIPE_THRESHOLD) {
          const dir = Math.sign(swipeDy)
          const now = event.timeStamp ?? performance.now()
          const dt = Math.max((now - this.touch.anchorTime) / 1000, 0.016)
          const pxPerSec = Math.abs(swipeDy) / dt
          const swipeSpeed = THREE.MathUtils.lerp(
            MIN_SCROLL_SPEED_SCALE,
            MAX_SCROLL_SPEED_SCALE,
            THREE.MathUtils.smoothstep(pxPerSec, 260, 1600),
          )
          if (dir !== this.touch.triggeredDirection) {
            this.stepScroll(dir, swipeSpeed, true)
            this.touch.triggeredDirection = dir
            this.touch.anchorY = event.clientY
            this.touch.anchorTime = now
          } else if (Math.sign(dy) === dir) {
            this.touch.anchorY = event.clientY
            this.touch.anchorTime = now
          }
        }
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
    if (this.portal.active) {
      const portalDir = this.portal.target === 1 ? 1 : -1
      if (dir === portalDir) {
        this.portal.speedScale = Math.max(this.portal.speedScale, speed)
        return false
      }
      this.portal.target = dir > 0 ? 1 : 0
      this.portal.speedScale = speed
      this.inputDirection = dir
      this.wheelLockedDirection = dir
      return true
    }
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
    if (!this.transitioning) {
      if (this.progress >= 0.999 && dir > 0) {
        this.inputDirection = dir
        this.wheelLockedDirection = dir
        return this.startPortal(1, speed)
      }
      if (this.progress <= 0.001 && dir < 0) {
        if (!this.portalUnlocked) return false
        this.inputDirection = dir
        this.wheelLockedDirection = dir
        return this.startPortal(0, speed)
      }
    }
    const target = dir > 0
      ? VISIT_STOPS.find(stop => stop > this.progress + 1e-6)
      : VISIT_STOPS.findLast(stop => stop < this.progress - 1e-6)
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
    if (!this.experience.ready || this.portal.active) return
    const target = THREE.MathUtils.clamp(progress, 0, 1)
    if (target === this.targetProgress && (!this.transitioning || scrub === this.scrubbing)) {
      if (target === 0 && this.progress === 0) this.resetHome()
      return
    }
    if (target > 0 && this.progress <= 0.001) {
      this.planetAssembled = false
    } else if (target < 1 && this.progress >= 0.999 && this.planetAssembled) {
      this.planetAssembled = false
      this.experience.world.planetCore.group.visible = true
      this.experience.world.planetCore.setFracture(1)
    }
    this.flightSpeedScale = speedScale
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
      this.flight.apply(this.route, this.progress, this.referenceCamera, true)
      const dir = Math.sign(target - this.progress)
      const endStop = dir > 0
        ? (VISIT_STOPS.find(stop => stop > this.progress) ?? target)
        : (VISIT_STOPS.findLast(stop => stop < this.progress) ?? target)
      if (endStop === 1 && this.progress === PATH_STOPS[4]) {
        // Dynamic overhead dive straight from the user's orbited Asteroid 3 pose:
        // never races back around Asteroid 3 to the default arrival position.
        this.route.dynamicArrival = buildDynamicStatueArrival(
          this.route, camera.instance, this.inspecting ? camera.focus : this.inspectionRejoin.pivot
        )
        this.inspectionRejoin.active = false
      } else if (endStop === 1 && this.progress < 0.86) {
        // Mid-spiral interruption still blends smoothly onto the active curve.
        this.inspectionRejoin.captureBlend(
          this.progress, endStop, camera.instance, this.referenceCamera,
          this.inspecting ? camera.focus : this.inspectionRejoin.pivot, 0.89
        )
      } else {
        if (endStop <= PATH_STOPS[4]) this.route.dynamicArrival = null
        const rejoinStop = endStop === 0 && this.progress > PATH_STOPS[1] ? PATH_STOPS[1] : endStop
        journeyPose(this.route, rejoinStop, this.targetCamera.position, this.targetFocus, this.targetCamera.up)
        this.targetCamera.lookAt(this.targetFocus)
        this.flight.apply(this.route, rejoinStop, this.targetCamera, this.reducedMotion.matches)
        const midProgress = rejoinStop !== endStop ? null : (this.progress + endStop) * 0.5
        if (midProgress !== null) journeyPose(this.route, midProgress, this.midPosition, this.midFocus, this.midUp)
        this.inspectionRejoin.capture(this.progress, rejoinStop, camera.instance, this.referenceCamera, this.referenceFocus,
          this.inspecting ? camera.focus : this.inspectionRejoin.pivot, this.targetCamera.position,
          this.targetCamera.quaternion, midProgress === null ? null : this.midPosition, this.route.targets)
      }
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

  ensureRoute() {
    if (this.route) return this.route
    const camera = this.experience.camera
    this.route = createJourneyPath(camera)
    const { targets, approachDirections, burstTargets, up } = this.route
    this.experience.world.planetCore.setShardRoute(targets.slice(0, 3), approachDirections.slice(0, 3), burstTargets, up)
    this.experience.world.instagram.setTarget(targets[3], approachDirections[3], up)
    return this.route
  }

  startPortal(targetEnd, speedScale = MIN_SCROLL_SPEED_SCALE) {
    if (!this.experience.ready) return false
    if (targetEnd === 0 && !this.portalUnlocked) return false
    const camera = this.experience.camera
    const world = this.experience.world
    this.ensureRoute()
    const portal = this.portal
    portal.active = true
    portal.velocity = 0
    portal.motion.velocity = 0
    portal.speedScale = THREE.MathUtils.clamp(speedScale, MIN_SCROLL_SPEED_SCALE, MAX_SCROLL_SPEED_SCALE)
    if (targetEnd === 1) {
      portal.t = 0
      portal.target = 1
      portal.reassemble = !this.planetAssembled
      portal.showInstagram = true
      portal.homeQuat.copy(camera.homeQuaternion)
      portal.homeDistance = this.route.homeDistance
    } else {
      portal.t = 1
      portal.target = 0
      portal.reassemble = false
      portal.showInstagram = false
      portal.homeQuat.copy(camera.orbitQuaternion)
      portal.homeDistance = camera.distance
    }
    portal.homeUp.set(0, 1, 0).applyQuaternion(portal.homeQuat)
    const ig = world.instagram
    const startYaw = ig?.logoYaw ?? 0
    const targetYaw = Math.round(startYaw / Math.PI) * Math.PI
    portal.startYaw = startYaw
    portal.targetYaw = targetYaw
    if (ig) {
      ig.drag = null
      ig.yawVelocity = 0
      ig.targetLogoYaw = targetYaw
    }
    this.transitioning = false
    this.manual = false
    this.scrubbing = false
    this.scrubVelocity = 0
    this.inspecting = false
    this.inspectionRejoin.active = false
    this.impactElapsed = IMPACT_DURATION
    camera.isDragging = false
    camera.angularVelocity = { x: 0, y: 0 }
    if (this.reducedMotion.matches) {
      portal.t = targetEnd
      this.finishPortal()
    } else {
      this.updateUI()
    }
    return true
  }

  updatePortal(dt) {
    const portal = this.portal
    const dir = Math.sign(portal.target - portal.t)
    const reassembling = portal.reassemble && portal.t >= 0.5 && dir > 0
    if (dir !== 0) {
      if (reassembling) {
        // Drive the reassembly half with the exact same advanceJourney curve and
        // speed as returning from Asteroid 1 (p: 0.50 -> 0.00).
        const curP = 0.5 * (1 - THREE.MathUtils.clamp((portal.t - 0.5) / 0.5, 0, 1))
        const nextP = advanceJourney(curP, 0, dt, this.reducedMotion.matches, portal.motion, this.route?.travelTimes, portal.speedScale)
        portal.t = nextP <= 0 ? 1 : 0.5 + 0.5 * (1 - nextP / 0.5)
        portal.velocity = 0
      } else {
        portal.motion.velocity = 0
        const dist = Math.abs(portal.target - portal.t)
        const baseSpeed = 0.36 * portal.speedScale
        const desiredSpeed = dir * baseSpeed * THREE.MathUtils.clamp(dist * 4.5, 0.25, 1)
        const accel = 1 - Math.exp(-dt * 12)
        portal.velocity = THREE.MathUtils.lerp(portal.velocity, desiredSpeed, accel)
        const step = portal.velocity * dt
        if (Math.abs(step) >= dist || Math.sign(portal.target - (portal.t + step)) !== dir) {
          portal.t = portal.target
          portal.velocity = 0
        } else {
          portal.t = THREE.MathUtils.clamp(portal.t + step, 0, 1)
        }
      }
    }
    const camera = this.experience.camera
    const world = this.experience.world
    const t = portal.t
    const reduced = this.reducedMotion.matches
    const warpPulse = Math.exp(-Math.pow((t - 0.5) / 0.14, 2))
    camera.instance.fov = Config.camera.fov + (reduced ? 0 : 7 * warpPulse)
    camera.instance.updateProjectionMatrix()

    if (t < 0.5) {
      world.nebula.setReveal(1 - 0.45 * warpPulse)
      world.stars.setReveal(1 - 0.25 * warpPulse)
      portal.showInstagram = true
      world.planetCore.group.visible = false
      const u = THREE.MathUtils.clamp(t / 0.5, 0, 1)
      const dive = Math.pow(u, 1.55)
      const ringCenter = this.route.targets[3]
      const heroPos = this.route.positions[5]
      this.portalDir.copy(ringCenter).sub(heroPos).normalize()
      this.portalNear.copy(ringCenter).addScaledVector(this.portalDir, 0.45)
      camera.instance.position.copy(heroPos).lerp(this.portalNear, dive)
      this.portalLook.copy(ringCenter).addScaledVector(this.portalDir, 10 * dive)
      camera.instance.up.copy(this.route.ups[5])
      camera.instance.lookAt(this.portalLook)
      const ig = world.instagram
      if (ig && 'logoYaw' in ig) {
        const align = THREE.MathUtils.smootherstep(u, 0, 0.55)
        const yaw = THREE.MathUtils.lerp(portal.startYaw, portal.targetYaw, align)
        ig.logoYaw = yaw
        ig.targetLogoYaw = yaw
        ig.yawVelocity = 0
      }
    } else {
      portal.showInstagram = false
      world.planetCore.group.visible = true
      const v = THREE.MathUtils.clamp((t - 0.5) / 0.5, 0, 1)
      this.portalDir.set(0, 0, 1).applyQuaternion(portal.homeQuat).normalize()
      this.portalNear.copy(this.portalDir).multiplyScalar(portal.homeDistance)
      if (portal.reassemble) {
        // Reuse the exact Asteroid 1 -> Planet choreography: arrive at HOME by
        // p = PATH_STOPS[1] (0.26), then hold still watching fracture sweep 1 -> 0
        // with the identical backdrop dimming and push kick.
        const p = 0.5 * (1 - v)
        const approachRaw = THREE.MathUtils.clamp((p - PATH_STOPS[1]) / (0.5 - PATH_STOPS[1]), 0, 1)
        const approach = THREE.MathUtils.lerp(approachRaw, THREE.MathUtils.smoothstep(approachRaw, 0, 1), 0.30)
        this.portalFar.copy(this.portalDir).multiplyScalar(portal.homeDistance + 12)
        camera.instance.position.copy(this.portalNear).lerp(this.portalFar, approach)
        camera.instance.up.copy(portal.homeUp)
        camera.instance.lookAt(0, 0, 0)
        const fracture = THREE.MathUtils.clamp(p / FRACTURE_END, 0, 1)
        world.planetCore.setFracture(reduced ? 0 : fracture)
        if (!reduced) {
          const push = THREE.MathUtils.smootherstep(fracture, 0, .23) * (1 - THREE.MathUtils.smootherstep(fracture, .25, .53))
          camera.instance.translateZ(-.18 * push)
        }
        const backdropPhase = p / FRACTURE_END
        const dim = reduced ? 0 : THREE.MathUtils.smootherstep(backdropPhase, 0, 0.40)
          * (1 - THREE.MathUtils.smootherstep(backdropPhase, 0.49, 1.40))
        world.nebula.setReveal(Math.min(1 - 0.45 * warpPulse, 1 - 0.68 * dim))
        world.stars.setReveal(Math.min(1 - 0.25 * warpPulse, 1 - 0.45 * dim))
      } else {
        world.nebula.setReveal(1 - 0.45 * warpPulse)
        world.stars.setReveal(1 - 0.25 * warpPulse)
        const emerge = 1 - Math.pow(1 - v, 2.2)
        this.portalFar.copy(this.portalDir).multiplyScalar(portal.homeDistance + 28)
        camera.instance.position.copy(this.portalFar).lerp(this.portalNear, emerge)
        camera.instance.up.copy(portal.homeUp)
        camera.instance.lookAt(0, 0, 0)
        world.planetCore.setFracture(0)
      }
    }
    camera.instance.updateMatrixWorld()
    this.updateUI()
    if (portal.t === portal.target) this.finishPortal()
  }

  finishPortal() {
    const landedHome = this.portal.target === 1
    const camera = this.experience.camera
    const world = this.experience.world
    camera.instance.fov = Config.camera.fov
    camera.instance.updateProjectionMatrix()
    world.nebula.setReveal(1)
    world.stars.setReveal(1)
    this.portal.active = false
    this.portal.showInstagram = false
    this.portal.velocity = 0
    this.portal.motion.velocity = 0
    this.transitioning = false
    this.manual = false
    this.scrubbing = false
    this.scrubVelocity = 0
    if (landedHome) {
      this.progress = 0
      this.targetProgress = 0
      this.planetAssembled = true
      world.planetCore.group.visible = true
      world.planetCore.setFracture(0)
      camera.focus.set(0, 0, 0)
      camera.orbitQuaternion.copy(this.portal.homeQuat)
      camera.distance = this.portal.homeDistance
      camera.targetDistance = this.portal.homeDistance
      camera.updateCameraTransform()
      this.route = null
    } else {
      this.progress = 1
      this.targetProgress = 1
      this.portalUnlocked = true
      world.planetCore.group.visible = !this.planetAssembled
      world.planetCore.setFracture(this.planetAssembled ? 0 : 1)
      camera.focus.copy(this.route.targets[3])
      const dist = arrivalDistance(camera, 3)
      camera.instance.position.copy(this.route.positions[5])
      camera.instance.up.copy(this.route.ups[5])
      camera.instance.lookAt(camera.focus)
      camera.distance = dist
      camera.targetDistance = dist
      camera.orbitQuaternion.copy(camera.instance.quaternion)
      camera.updateCameraTransform()
    }
    this.updateUI()
  }

  beginInspection() {
    if (!this.experience.ready || this.portal.active || (this.transitioning && (!this.manual || this.progress !== this.targetProgress))) return false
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
    this.route.aspect = camera.instance.aspect
    refreshAsteroidArcs(this.route)
  }

  updateUI() {
    if (this.portal.active) {
      this.hint.dataset.direction = this.portal.target === 1 ? 'down' : 'up'
      this.hint.setAttribute('aria-label', this.portal.target === 1
        ? 'Traveling through Instagram ring to Home'
        : 'Traveling through Instagram ring to Instagram')
      if (this.status.textContent !== 'PORTAL TRANSITION') this.status.textContent = 'PORTAL TRANSITION'
      document.body.dataset.world = 'journey'
      document.body.dataset.worldTransition = 'active'
      return
    }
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
    this.hint.dataset.direction = 'down'
    this.hint.setAttribute('aria-label', p > 0.999 ? 'Scroll through Instagram ring back to Home' : 'Scroll through the asteroids to Instagram')
    const number = Math.max(1, this.index).toString().padStart(2, '0')
    const title = this.index === 4 ? 'INSTAGRAM / @cyr3s_com' : 'ASTEROID ' + number
    const stage = p < 0.001 ? 'HOME WORLD' : p < 0.40 ? 'THREE PLANET FRAGMENTS' : title
    if (this.status.textContent !== stage) this.status.textContent = stage
    const resting = VISIT_STOPS.some(stop => Math.abs(p - stop) < 0.0001)
    document.body.dataset.world = p < 0.001 ? 'home' : resting ? (this.index === 4 ? 'socials' : 'asteroid') : 'journey'
    document.body.dataset.worldTransition = resting ? 'complete' : 'active'
  }

  update() {
    if (!this.experience.ready || !this.route || document.hidden) return
    const dt = Math.min(this.experience.time.delta, 64) / 1000
    if (this.portal.active) {
      this.updatePortal(dt)
      return
    }
    if (!this.transitioning) return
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
        : advanceJourney(this.progress, this.targetProgress, dt, this.reducedMotion.matches, this.flight, this.route.travelTimes, this.flightSpeedScale)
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
    this.flight.updateLens(dt, reduced || stop >= 0)
    this.flight.apply(this.route, reduced ? VISIT_STOPS[reducedIndex] : p, camera.instance, reduced, this.inspectionRejoin.active)
    if (!reduced) {
      const push = THREE.MathUtils.smootherstep(fracture, 0, .23) * (1 - THREE.MathUtils.smootherstep(fracture, .25, .53))
      camera.instance.translateZ(-.18 * push)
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
      if (stop === 4) this.portalUnlocked = true
      if (stop === 0) this.planetAssembled = true
      if (stop <= 3 && this.route) this.route.dynamicArrival = null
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


