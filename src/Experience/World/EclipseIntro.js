import * as THREE from 'three'
import { Config } from '../Config.js'
import FlightScenery from './FlightScenery.js'
import { flightPose, FLIGHT_DURATION, BACKDROP_REVEAL_START, LANDING_START, LANDING_LEVEL_START } from './FlightPath.js'

export default class EclipseIntro {
  constructor(experience) {
    this.experience = experience
    this.planet = experience.world.planetCore
    this.elapsed = 0
    this.active = false
    this.done = false
    this.bgTimer = null
    this.lastWallTime = 0
    this.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
    this.position = new THREE.Vector3()
    this.rotation = new THREE.Euler(0,0,0,'YXZ')
    this.turn = new THREE.Quaternion()
    this.planet.group.visible = false
    experience.world.stars.points.visible = false
    experience.renderer.instance.setClearColor(0x000000)
    this.scenery = new FlightScenery(experience)
    this.motionChanged = () => { if (this.active && this.reducedMotion.matches) this.finish() }
    this.onKey = event => { if (this.active && event.key === 'Escape') this.finish() }
    this.onVisibilityChange = () => {
      if (!this.active) return
      if (document.hidden) {
        this.lastWallTime = performance.now()
      } else {
        this.advanceHidden()
        if (this.experience.time && 'current' in this.experience.time) this.experience.time.current = performance.now()
      }
    }
    this.reducedMotion.addEventListener('change', this.motionChanged)
    window.addEventListener('keydown', this.onKey)
  }

  fitCamera() {
    const camera = this.experience.camera
    const halfFov = THREE.MathUtils.degToRad(Config.camera.fov / 2)
    const desktop = this.experience.sizes.width >= 1024
    camera.distance = Math.max(desktop ? 5.75 : 5.5,
      this.planet.framingRadius / (Math.tan(halfFov)*Math.min(1,camera.instance.aspect)*(desktop ? 0.635 : 0.71)))
    camera.targetDistance = camera.distance
    if (this.active) this.apply(this.elapsed)
    else camera.updateCameraTransform()
  }

  prepareHomeFrame() {
    const { world, postProcessing } = this.experience
    this.fitCamera()
    // The backdrop reveal, descent and HOME have different views, so warm
    // each through the normal renderer while the loader covers the canvas.
    world.nebula.setReveal(1)
    world.milkyWay.update()
    this.planet.group.visible = true
    world.stars.setReveal(1)
    world.passingStars.group.visible = true
    world.instagram?.prepareWarm?.()
    try {
      this.planet.setReveal(1)
      for (const time of [BACKDROP_REVEAL_START + 0.1, (LANDING_START + LANDING_LEVEL_START) / 2, FLIGHT_DURATION]) {
        this.setFlightCamera(time)
        postProcessing.update()
      }
      if (this.planet.burst) {
        this.planet.setFracture(0.445)
        this.planet.burst.faceView(this.experience.camera.instance, this.experience.sizes.pixelRatio)
        postProcessing.update()
      }
      if (!this.reducedMotion.matches && typeof matchMedia === 'function' && matchMedia('(any-hover: hover)').matches) {
        postProcessing.warmExploreWater?.()
      }
    } finally {
      world.instagram?.finishWarm?.()
      if (this.planet.burst) this.planet.setFracture(0)
      world.nebula.setReveal(0)
      world.milkyWay.update()
      this.planet.group.visible = false
      this.planet.setReveal(0)
      world.stars.setReveal(0)
      world.passingStars.group.visible = false
      this.fitCamera()
    }
  }

  startBackgroundLoop() {
    this.lastWallTime = performance.now()
    document.addEventListener?.('visibilitychange', this.onVisibilityChange)
    this.bgTimer = setInterval(() => {
      if (document.hidden) this.advanceHidden()
    }, 120)
    this.bgTimer?.unref?.()
  }

  stopBackgroundLoop() {
    if (this.bgTimer !== null) {
      clearInterval(this.bgTimer)
      this.bgTimer = null
    }
    document.removeEventListener?.('visibilitychange', this.onVisibilityChange)
  }

  advanceHidden() {
    if (!this.active) return
    const now = performance.now()
    const dt = Math.max(0, (now - this.lastWallTime) / 1000)
    this.lastWallTime = now
    if (dt <= 0) return
    this.elapsed += dt
    if (this.elapsed >= FLIGHT_DURATION) this.finish()
    else this.apply(this.elapsed)
  }

  start() {
    if (this.active || this.done) return
    this.fitCamera()
    this.active = true
    this.experience.world.stars.points.visible = true
    this.scenery.root.visible = true
    this.apply(0)
    this.startBackgroundLoop()
    if (this.reducedMotion.matches) this.finish()
  }

  setFlightCamera(time) {
    const { camera } = this.experience
    const pose = flightPose(time, camera.distance, this.position, this.rotation,
      this.experience.sizes.width < 768, camera.instance.aspect)
    camera.instance.position.copy(this.position).applyQuaternion(camera.homeQuaternion)
    this.turn.setFromEuler(this.rotation)
    camera.instance.quaternion.copy(camera.homeQuaternion).multiply(this.turn)
    camera.instance.up.set(0,1,0).applyQuaternion(camera.instance.quaternion)
    const fov = Config.camera.fov + pose.rush * 5
    if (camera.instance.fov !== fov) {
      camera.instance.fov=fov
      camera.instance.updateProjectionMatrix()
    }
    camera.instance.updateMatrixWorld()
    return pose
  }

  apply(time) {
    const {camera, world} = this.experience
    const pose = this.setFlightCamera(time)
    // Enable C3 at the start of the descent, while it is still below frame.
    const showPlanet = time >= LANDING_START
    if (this.planet.group.visible !== showPlanet) {
      this.planet.group.visible = showPlanet
      this.planet.setReveal(Number(showPlanet))
    }
    const light = THREE.MathUtils.smoothstep(time,0,1)
    world.environment.ambientLight.intensity=1.2*light
    world.environment.fillLight.intensity=1.15*light
    world.environment.keyLight.intensity=3.2*light
    world.environment.rimLight.intensity=1.1*light
    world.stars.setReveal(light*(0.45+pose.arrival*0.55))
    // Keep the distant sky around the viewer while crossing the star shell.
    world.stars.points.position.copy(camera.instance.position).multiplyScalar(1-pose.arrival)
    world.nebula.setReveal(THREE.MathUtils.smoothstep(time, BACKDROP_REVEAL_START, FLIGHT_DURATION))
    this.scenery.update(time,pose.rush,pose.fade)
    this.experience.renderer.instance.setClearColor(Config.colors.bg)
    const stage = time < 2 ? 'drift' : time < BACKDROP_REVEAL_START ? 'acceleration'
      : time < FLIGHT_DURATION - 0.75 ? 'arrival' : 'settling'
    if (document.body.dataset.intro !== stage) document.body.dataset.intro = stage
  }

  update() {
    if (!this.active) return
    this.lastWallTime = performance.now()
    this.elapsed += Math.min(this.experience.time.delta,64)/1000
    if (this.elapsed>=FLIGHT_DURATION) this.finish()
    else this.apply(this.elapsed)
  }

  finish() {
    if (this.done) return
    this.done=true
    this.active=false
    this.stopBackgroundLoop()
    this.apply(FLIGHT_DURATION)
    const camera=this.experience.camera
    camera.focus.set(0,0,0)
    camera.orbitQuaternion.copy(camera.homeQuaternion)
    camera.angularVelocity.x=0; camera.angularVelocity.y=0
    camera.updateCameraTransform()
    // Detach immediately; release GPU resources outside the HOME handoff frame.
    this.scenery.root.removeFromParent()
    if (window.requestIdleCallback) {
      window.requestIdleCallback(() => this.scenery.destroy(), { timeout: 1200 })
    } else {
      this.scenery.destroy()
    }
    this.reducedMotion.removeEventListener('change',this.motionChanged)
    window.removeEventListener('keydown',this.onKey)
    this.experience.ready=true
    document.body.classList.add('scene-ready')
    document.body.dataset.intro='complete'
  }
}

