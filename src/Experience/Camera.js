import * as THREE from 'three'
import { releaseWeight } from './JourneyInput.js'
import Experience from './Experience.js'
import { Config } from './Config.js'

const { clamp, smootherstep } = THREE.MathUtils
const axis = new THREE.Vector3()
const turn = new THREE.Quaternion()
const coastRate = 6.6

export default class Camera {
  constructor() {
    this.experience = new Experience()
    this.sizes = this.experience.sizes
    this.scene = this.experience.scene
    this.canvas = this.experience.canvas
    this.focus = new THREE.Vector3()
    this.distance = this.targetDistance = 5.5
    const home = Config.camera.homeOrbit
    this.homeQuaternion = new THREE.Quaternion().setFromEuler(new THREE.Euler(home.pitch, home.yaw, home.roll, 'YXZ'))
    this.orbitQuaternion = this.homeQuaternion.clone()
    this.isDragging = false
    this.pointer = null
    this.angularVelocity = { x: 0, y: 0 }
    this.recenter = null
    this.parallax = new THREE.Vector2()
    this.cursor = new THREE.Vector2()
    this.viewTime = 0
    this.basePosition = new THREE.Vector3()
    this.baseRotation = new THREE.Quaternion()
    this.baseUp = new THREE.Vector3()
    this.offset = new THREE.Vector3()
    this.rotation = new THREE.Euler(0, 0, 0, 'YXZ')
    this.setInstance()
    this.setOrbitControls()
  }

  setInstance() {
    this.instance = new THREE.PerspectiveCamera(Config.camera.fov,
      this.sizes.width / this.sizes.height, Config.camera.near, Config.camera.far)
    this.updateCameraTransform()
    this.scene.add(this.instance)
  }

  setOrbitControls() {
    this.events = new AbortController()
    const options = { signal: this.events.signal, passive: true }
    this.canvas.addEventListener('pointerdown', e => {
      const { ready, navigation } = this.experience
      if (!ready || navigation?.progress === 1 || e.pointerType === 'touch' || e.isPrimary === false || e.button !== 0) return
      this.setGrab(e.clientX, e.clientY)
      this.pointer = { id: e.pointerId, x: e.clientX, y: e.clientY, time: e.timeStamp }
      this.angularVelocity.x = this.angularVelocity.y = 0
    }, options)
    window.addEventListener('pointermove', e => {
      if (e.pointerType === 'touch' || e.isPrimary === false) return
      this.cursor.set(e.clientX / this.sizes.width * 2 - 1, 1 - 2 * e.clientY / this.sizes.height)
      const last = this.pointer
      if (!last || e.pointerId !== last.id) return
      const dx = e.clientX - last.x, dy = e.clientY - last.y
      if (!this.isDragging) {
        // Share the project panel's six-pixel click tolerance.
        if (dx * dx + dy * dy < 36) return
        if (!this.experience.navigation.beginInspection()) return
        this.canvas.setPointerCapture?.(e.pointerId)
        this.canvas.classList.add('is-orbiting')
        this.isDragging = true
      }
      this.dragBy(-dx, -dy, e.timeStamp - last.time)
      last.x = e.clientX
      last.y = e.clientY
      last.time = e.timeStamp
    }, options)
    const end = e => {
      if (this.pointer?.id !== e.pointerId) return
      this.endDrag(e.type !== 'pointerup', e.timeStamp - this.pointer.time)
    }
    window.addEventListener('pointerup', end, options)
    window.addEventListener('pointercancel', end, options)
    this.canvas.addEventListener('lostpointercapture', end, options)
    document.addEventListener('pointerleave', () => this.cursor.set(0, 0), options)
    window.addEventListener('blur', () => {
      this.endDrag(true)
      this.cursor.set(0, 0)
    }, options)
  }

  setGrab(x, y) {
    const { width, height } = this.sizes
    const radius = Math.hypot(x - width / 2, y - height / 2) / Math.min(width, height)
    this.leverage = .91 + .22 * THREE.MathUtils.smoothstep(radius, .06, .38)
  }

  dragBy(dx, dy, milliseconds, touch = false) {
    dx *= this.leverage ?? 1
    dy *= this.leverage ?? 1
    const gain = touch ? clamp(2.42 / this.sizes.width, .0039, .0066)
      : clamp(3.05 / this.sizes.height, .0027, .0048)
    const dt = clamp(milliseconds / 1000 || 1 / 60, .004, .065)
    const follow = 1 - Math.exp(-dt * 29)
    const speed = this.angularVelocity
    speed.x += (clamp(dx * gain / dt, -2.4, 2.4) - speed.x) * follow
    speed.y += (clamp(dy * gain / dt, -2.4, 2.4) - speed.y) * follow
    this.applyOrbitRotation(dx * gain, dy * gain)
  }

  endDrag(stop = false, held = 0) {
    if (this.pointer && this.canvas?.hasPointerCapture?.(this.pointer.id)) {
      this.canvas.releasePointerCapture(this.pointer.id)
    }
    this.canvas?.classList.remove('is-orbiting')
    this.isDragging = false
    this.pointer = null
    const weight = stop || this.experience.navigation?.reducedMotion.matches ? 0 : releaseWeight(held)
    this.angularVelocity.x *= weight
    this.angularVelocity.y *= weight
  }

  applyOrbitRotation(deltaX, deltaY) {
    this.recenter = null
    const angle = Math.hypot(deltaX, deltaY)
    if (angle < 1e-10) return
    // A single local rotation keeps the release axis invariant across
    // framerates and never relies on a world-up pole.
    axis.set(deltaY / angle, deltaX / angle, 0)
    this.orbitQuaternion.multiply(turn.setFromAxisAngle(axis, angle)).normalize()
  }

  returnTo(quaternion, immediate = false) {
    this.endDrag(true)
    const angle = this.orbitQuaternion.angleTo(quaternion)
    if (immediate || angle < .001) {
      this.orbitQuaternion.copy(quaternion)
      this.recenter = null
      this.updateCameraTransform()
      return
    }
    this.recenter = { from: this.orbitQuaternion.clone(), to: quaternion.clone(),
      elapsed: 0, duration: .45 + .88 * angle / Math.PI }
  }

  updateCameraTransform() {
    const { instance, orbitQuaternion } = this
    instance.position.set(0, 0, this.distance).applyQuaternion(orbitQuaternion).add(this.focus)
    instance.up.set(0, 1, 0).applyQuaternion(orbitQuaternion)
    instance.quaternion.copy(orbitQuaternion)
    instance.updateMatrixWorld()
  }

  resize() {
    this.instance.aspect = this.sizes.width / this.sizes.height
    this.instance.updateProjectionMatrix()
  }

  update() {
    const { time, navigation, contactPanel, explorePanel } = this.experience
    if (contactPanel?.isOpen || explorePanel?.isOpen) return
    const dt = clamp(time.delta / 1000, 0, .064)
    const reduced = navigation?.reducedMotion.matches
    if (this.recenter) {
      const reset = this.recenter
      reset.elapsed += dt
      const u = reduced ? 1 : smootherstep(reset.elapsed, 0, reset.duration)
      this.orbitQuaternion.slerpQuaternions(reset.from, reset.to, u)
      if (u >= 1) this.recenter = null
    } else if (!this.isDragging) {
      const speed = this.angularVelocity
      if (!reduced && Math.abs(speed.x) + Math.abs(speed.y) > .0002) {
        const rate = coastRate + (navigation?.index === 1 ? 1.25 : navigation?.index === 2 ? -.55 : 0)
        const decay = Math.exp(-rate * dt)
        const area = (1 - decay) / rate
        this.applyOrbitRotation(speed.x * area, speed.y * area)
        speed.x *= decay
        speed.y *= decay
      } else speed.x = speed.y = 0
    }
    this.distance += (this.targetDistance - this.distance) * (1 - Math.exp(-dt * 8))
    this.updateCameraTransform()
  }

  // Parallax belongs to the rendered view only. The flight, drag and
  // raycasting code share a stable base pose even on the first frame of input.
  applyViewOffset() {
    const { ready, navigation, time, contactPanel, explorePanel } = this.experience
    if (!ready || navigation.reducedMotion.matches) {
      this.parallax.set(0, 0)
      return
    }
    const dt = clamp(time.delta / 1000, 0, .064)
    if (!contactPanel?.isOpen && !explorePanel?.isOpen) {
      this.viewTime += dt
      const rest = !navigation.transitioning && !this.isDragging && !this.recenter && navigation.resumeTarget == null
      const coast = Math.hypot(this.angularVelocity.x, this.angularVelocity.y)
      const amount = rest ? (navigation.index === 4 ? .32 : 1) * Math.exp(-4 * coast) : 0
      const follow = 1 - Math.exp(-dt * (rest ? 4.4 : 9.5))
      const x = this.cursor.x * .029 + .0052 * Math.sin(this.viewTime * .43) + .0018 * Math.sin(this.viewTime * .19)
      const y = this.cursor.y * .019 + .0038 * Math.sin(this.viewTime * .61)
      this.parallax.x += (x * amount - this.parallax.x) * follow
      this.parallax.y += (y * amount - this.parallax.y) * follow
    }
    if (this.parallax.lengthSq() < 1e-10) return
    this.offsetActive = true
    const view = this.instance
    this.baseRotation.copy(view.quaternion)
    this.basePosition.copy(view.position)
    this.baseUp.copy(view.up)
    const { x, y } = this.parallax
    const radius = Math.min(this.distance, 9)
    this.offset.set(x * radius, y * radius, 0).applyQuaternion(view.quaternion)
    view.position.add(this.offset)
    this.rotation.set(-y * .81, x * .81, 0)
    view.quaternion.multiply(turn.setFromEuler(this.rotation))
    view.up.set(0, 1, 0).applyQuaternion(view.quaternion)
    view.updateMatrixWorld()
  }

  restoreView() {
    if (!this.offsetActive) return
    this.instance.quaternion.copy(this.baseRotation)
    this.instance.position.copy(this.basePosition)
    this.instance.up.copy(this.baseUp)
    this.instance.updateMatrixWorld()
    this.offsetActive = false
  }

  destroy() {
    this.endDrag(true)
    this.events.abort()
    this.instance.removeFromParent()
  }
}
