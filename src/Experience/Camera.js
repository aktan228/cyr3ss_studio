import * as THREE from 'three'
import Experience from './Experience.js'
import { Config } from './Config.js'

export default class Camera {
  constructor() {
    this.experience = new Experience()
    this.sizes = this.experience.sizes
    this.scene = this.experience.scene
    this.canvas = this.experience.canvas

    // Orbital Camera State (Spaceship flying around the planet)
    this.focus = new THREE.Vector3()
    this.distance = 5.5
    this.targetDistance = 5.5
    const home = Config.camera.homeOrbit
    this.homeQuaternion = new THREE.Quaternion().setFromEuler(new THREE.Euler(home.pitch, home.yaw, home.roll, 'YXZ'))
    this.orbitQuaternion = this.homeQuaternion.clone()
    this.isDragging = false
    this.previousPointer = { x: 0, y: 0 }
    this.angularVelocity = { x: 0, y: 0 }
    this.friction = 0.94

    this.setInstance()
    this.setOrbitControls()

  }

  setInstance() {
    this.instance = new THREE.PerspectiveCamera(
      Config.camera.fov,
      this.sizes.width / this.sizes.height,
      Config.camera.near,
      Config.camera.far
    )
    this.updateCameraTransform()
    this.scene.add(this.instance)
  }

  setOrbitControls() {
    window.addEventListener('pointerdown', (e) => {
      const navigation = this.experience.navigation
      if (!this.experience.ready || (navigation?.index === 5 && navigation.progress === 1) || e.pointerType === 'touch' || e.target !== this.canvas) return
      if (navigation && !navigation.beginInspection()) return
      this.isDragging = true
      this.previousPointer = { x: e.clientX, y: e.clientY }
      this.angularVelocity = { x: 0, y: 0 }
    })

    window.addEventListener('pointermove', (e) => {
      if (!this.isDragging) return

      const deltaX = e.clientX - this.previousPointer.x
      const deltaY = e.clientY - this.previousPointer.y

      // Inverse direction so dragging left orbits the camera right
      this.angularVelocity.x = -deltaX * 0.004
      this.angularVelocity.y = -deltaY * 0.004

      this.applyOrbitRotation(this.angularVelocity.x, this.angularVelocity.y)

      this.previousPointer = { x: e.clientX, y: e.clientY }
    })

    const stopDragging = () => {
      this.isDragging = false
    }

    window.addEventListener('pointerup', stopDragging)
    window.addEventListener('pointerleave', stopDragging)
  }

  applyOrbitRotation(deltaX, deltaY) {
    // Screen-space axes relative to current camera view
    const axisY = new THREE.Vector3(0, 1, 0).applyQuaternion(this.instance.quaternion)
    const axisX = new THREE.Vector3(1, 0, 0).applyQuaternion(this.instance.quaternion)

    const qY = new THREE.Quaternion().setFromAxisAngle(axisY, deltaX)
    const qX = new THREE.Quaternion().setFromAxisAngle(axisX, deltaY)

    this.orbitQuaternion.premultiply(qY)
    this.orbitQuaternion.premultiply(qX)
  }

  updateCameraTransform() {
    // Position camera on sphere of radius `distance` around (0, 0, 0)
    const offset = new THREE.Vector3(0, 0, this.distance)
    offset.applyQuaternion(this.orbitQuaternion)

    this.instance.position.copy(offset).add(this.focus)

    // Calculate camera up-vector from quaternion so it never locks
    const upVector = new THREE.Vector3(0, 1, 0).applyQuaternion(this.orbitQuaternion)
    this.instance.up.copy(upVector)

    this.instance.lookAt(this.focus)
  }

  resize() {
    this.instance.aspect = this.sizes.width / this.sizes.height
    this.instance.updateProjectionMatrix()
  }

  update() {
    // Inertial gliding when released
    if (!this.isDragging) {
      if (Math.abs(this.angularVelocity.x) > 0.00005 || Math.abs(this.angularVelocity.y) > 0.00005) {
        this.applyOrbitRotation(this.angularVelocity.x, this.angularVelocity.y)
        this.angularVelocity.x *= this.friction
        this.angularVelocity.y *= this.friction
      }
    }

    // Smooth distance zoom damping
    this.distance += (this.targetDistance - this.distance) * 0.08

    this.updateCameraTransform()
  }
}
