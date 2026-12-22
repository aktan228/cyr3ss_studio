import * as THREE from 'three'
import { Config } from '../Config.js'
import FlightScenery from './FlightScenery.js'
import { flightPose, FLIGHT_DURATION, BACKDROP_REVEAL_START, LANDING_START } from './FlightPath.js'

const { degToRad, lerp, smootherstep } = THREE.MathUtils
// Give the loading UI a chance to paint between unique GPU states. A hidden
// document has no RAF, so loading there must not depend on a future frame.
const nextPaint = () => new Promise(resolve => {
  if (document.hidden || !window.requestAnimationFrame) {
    setTimeout(resolve, 0)
    return
  }
  // Also cover a tab becoming hidden between registration and the next RAF.
  const timeout = setTimeout(() => { window.cancelAnimationFrame(frame); resolve() }, 120)
  const frame = window.requestAnimationFrame(() => { clearTimeout(timeout); resolve() })
})

export default class EclipseIntro {
  constructor(experience) {
    this.experience = experience
    this.planet = experience.world.planetCore
    this.elapsed = 0
    this.active = false
    this.done = false
    this.destroyed = false
    this.hiddenAt = null
    this.disposeHandle = null
    this.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
    this.skipFlight = this.reducedMotion.matches
    this.skipButton = document.getElementById?.('skip-intro')
    this.position = new THREE.Vector3()
    this.rotation = new THREE.Euler(0, 0, 0, 'YXZ')
    this.turn = new THREE.Quaternion()
    this.pose = {}
    this.planet.group.visible = false
    experience.world.stars.points.visible = false
    experience.renderer.instance.setClearColor(Config.colors.bg)
    this.scenery = new FlightScenery(experience, !this.skipFlight)
    this.onSkip = () => {
      if (!this.active) return
      // Commit HOME and return focus synchronously. A short exposure change
      // softens a long cut without delaying input or moving the camera.
      const remaining = FLIGHT_DURATION - this.elapsed
      this.finish()
      if (!this.reducedMotion.matches && remaining > .35) {
        this.exposure = this.experience.canvas?.animate?.(
          [{ opacity: 1 - .36 * smootherstep(remaining, .35, 1.8) }, { opacity: 1 }],
          { duration: 295, easing: 'cubic-bezier(.18,.67,.3,1)' },
        )
      }
    }
    this.motionChanged = () => { if (this.reducedMotion.matches) this.onSkip() }
    this.onKey = event => { if (event.key === 'Escape') this.onSkip() }
    this.onVisibilityChange = () => {
      const now = performance.now()
      if (document.hidden) {
        this.hiddenAt = now
      } else if (this.hiddenAt !== null) {
        // Account for suspended time once on resume. No hidden render timer.
        const elapsed = Math.max(0, now - this.hiddenAt) / 1000
        this.hiddenAt = null
        this.experience.time.current = now
        this.advance(elapsed)
      }
    }
  }

  homeDistance() {
    const aspect = this.experience.camera.instance.aspect
    const fill = lerp(.71, .60, smootherstep(aspect, .68, 1.45))
    return this.planet.framingRadius / (Math.tan(degToRad(Config.camera.fov / 2)) * Math.min(1, aspect) * fill)
  }

  fitCamera() {
    const camera = this.experience.camera
    camera.distance = camera.targetDistance = this.homeDistance()
    if (this.active) this.apply(this.elapsed)
    else camera.updateCameraTransform()
  }

  async prepareHomeFrame(report) {
    if (this.destroyed || this.active || this.done) return
    const { world, postProcessing, camera, sizes } = this.experience
    this.fitCamera()
    world.nebula.setReveal(1)
    world.milkyWay.update()
    world.stars.setReveal(1)
    this.planet.group.visible = true
    this.planet.setReveal(1)
    try {
      // Different programs are only visible during impact and once the
      // glyphs have mounted. Warm them with their real buffers and materials.
      if (this.planet.burst) {
        this.planet.setFracture(.445)
        this.planet.burst.faceView(camera.instance, sizes.pixelRatio)
        postProcessing.update()
        report?.(.25)
        await nextPaint()
        if (this.destroyed) return
        this.planet.setFracture(1)
        postProcessing.update()
        this.planet.setFracture(0)
        report?.(.5)
        await nextPaint()
        if (this.destroyed) return
      }
      world.passingStars.group.visible = true
      if (world.debris && !this.skipFlight) world.debris.mesh.visible = true
      world.instagram?.prepareWarm?.()
      postProcessing.update()
      if (!this.reducedMotion.matches && matchMedia('(any-hover: hover)').matches) {
        postProcessing.warmExploreWater?.()
      }
    } finally {
      if (!this.destroyed) {
        world.instagram?.finishWarm?.()
        if (this.planet.fractureProgress) this.planet.setFracture(0)
        world.passingStars.group.visible = false
        if (world.debris) world.debris.mesh.visible = false
      }
    }

    report?.(.8)
    // Stage the actual frame under the loader. All foreground GLBs are in
    // the opening frustum, so the first fly-by won't trigger shader compiles.
    await nextPaint()
    if (this.destroyed) return
    this.fitCamera()
    this.skipFlight ||= this.reducedMotion.matches
    this.scenery.root.visible = !this.skipFlight
    this.apply(this.skipFlight ? FLIGHT_DURATION : 0)
    world.milkyWay.update()
    postProcessing.update()
  }

  start() {
    if (this.active || this.done || this.destroyed) return
    this.fitCamera()
    this.active = true
    if (this.skipFlight || this.reducedMotion.matches) {
      this.finish()
      return
    }
    this.scenery.root.visible = true
    this.apply(0)
    if (this.skipButton) {
      this.skipButton.hidden = false
      this.skipButton.addEventListener('click', this.onSkip)
    }
    this.reducedMotion.addEventListener('change', this.motionChanged)
    window.addEventListener('keydown', this.onKey)
    document.addEventListener?.('visibilitychange', this.onVisibilityChange)
    if (document.hidden) this.hiddenAt = performance.now()
  }

  setFlightCamera(time) {
    const { camera } = this.experience
    const instance = camera.instance
    const pose = flightPose(time, camera.distance, this.position, this.rotation,
      instance.aspect < 1, instance.aspect, this.pose)
    instance.position.copy(this.position).applyQuaternion(camera.homeQuaternion)
    this.turn.setFromEuler(this.rotation)
    instance.quaternion.copy(camera.homeQuaternion).multiply(this.turn)
    instance.up.set(0, 1, 0).applyQuaternion(instance.quaternion)
    const fov = Config.camera.fov + pose.lensOffset
    if (instance.fov !== fov) {
      instance.fov = fov
      instance.updateProjectionMatrix()
    }
    instance.updateMatrixWorld()
    return pose
  }

  apply(time) {
    const { camera, world } = this.experience
    const pose = this.setFlightCamera(time)
    // C3 is already fully lit when its upper limb crosses the lower edge.
    const showPlanet = time >= LANDING_START
    if (this.planet.group.visible !== showPlanet) {
      this.planet.group.visible = showPlanet
      this.planet.setReveal(Number(showPlanet))
    }
    // Put the finite sky shells behind the planets, even at the opening
    // distance. Restore both original transforms before the HOME handoff.
    const sky = smootherstep(time, BACKDROP_REVEAL_START, FLIGHT_DURATION)
    const farSky = 1 - smootherstep(time, -.3, 5.2)
    world.stars.setReveal(lerp(.54, 1, sky))
    world.stars.points.position.copy(camera.instance.position).multiplyScalar(1 - pose.arrival)
    world.stars.points.scale.setScalar(1 + 4.4 * farSky)
    if (world.milkyWay?.group) {
      world.milkyWay.group.position.copy(world.stars.points.position)
      world.milkyWay.group.scale.setScalar(1 + 2 * farSky)
    }
    world.nebula.setReveal(lerp(.58, 1, sky))
    this.scenery.update(time, pose.rush, pose.fade)
    const stage = time < 1.25 ? 'drift' : time < LANDING_START ? 'acceleration'
      : time < FLIGHT_DURATION - .75 ? 'arrival' : 'settling'
    if (document.body.dataset.intro !== stage) document.body.dataset.intro = stage
  }

  advance(dt) {
    this.elapsed = Math.min(this.elapsed + dt, FLIGHT_DURATION)
    if (this.elapsed >= FLIGHT_DURATION) this.finish()
    else this.apply(this.elapsed)
  }

  update() {
    if (!this.active || document.hidden) return
    this.advance(THREE.MathUtils.clamp(this.experience.time.delta, 0, 64) / 1000)
  }

  unbind() {
    if (this.skipButton) {
      this.skipButton.hidden = true
      this.skipButton.removeEventListener('click', this.onSkip)
    }
    this.reducedMotion.removeEventListener('change', this.motionChanged)
    window.removeEventListener('keydown', this.onKey)
    document.removeEventListener?.('visibilitychange', this.onVisibilityChange)
    this.hiddenAt = null
  }

  finish() {
    if (this.done || this.destroyed) return
    const restoreFocus = this.skipButton && document.activeElement === this.skipButton
    this.done = true
    this.active = false
    this.elapsed = FLIGHT_DURATION
    this.unbind()
    this.apply(FLIGHT_DURATION)
    const camera = this.experience.camera
    camera.focus.set(0, 0, 0)
    camera.orbitQuaternion.copy(camera.homeQuaternion)
    camera.angularVelocity.x = camera.angularVelocity.y = 0
    camera.updateCameraTransform()
    // Detach immediately, release GPU resources outside the handoff frame.
    this.scenery.root.removeFromParent()
    if (window.requestIdleCallback) {
      this.disposeHandle = window.requestIdleCallback(() => {
        this.disposeHandle = null
        this.scenery.destroy()
      }, { timeout: 1200 })
    } else this.scenery.destroy()
    this.experience.ready = true
    document.body.classList.add('scene-ready')
    document.body.dataset.intro = 'complete'
    if (restoreFocus) document.getElementById('home-brand')?.focus({ preventScroll: true })
  }

  destroy() {
    if (this.destroyed) return
    this.destroyed = true
    this.exposure?.cancel()
    this.active = false
    this.unbind()
    if (this.disposeHandle !== null) window.cancelIdleCallback?.(this.disposeHandle)
    this.scenery.destroy()
  }
}

