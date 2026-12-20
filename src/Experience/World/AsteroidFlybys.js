import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { applyIntroSurface } from './IntroSurface.js'

export const ASTEROID_INTERVAL = 3.8
const MOTION_SPEED = 1.5
export const ASTEROID_CROSSING = 20 / MOTION_SPEED
export const ASTEROID_LIFETIME = 26 / MOTION_SPEED
export const ASTEROID_MODELS = ['asteroid-1a', 'asteroid-1e', 'asteroid-2a']

// Capture each trajectory at launch: camera orbit never steers a moving rock.
export default class AsteroidFlybys {
  constructor(experience) {
    this.experience = experience
    this.root = new THREE.Group()
    this.root.name = 'HOME / downloaded asteroid flybys'
    this.root.visible = false
    experience.scene.add(this.root)
    this.motion = matchMedia('(prefers-reduced-motion: reduce)')
    this.rocks = []
    this.resources = new Set()
    this.clock = 0
    this.nextSpawn = 0.8
    this.sequence = 0
    this.destroyed = false
    const loader = new GLTFLoader()
    // HOME owns the buffers and maps for the entire lifetime of the scene.
    // The intro only borrows them, with its own material and lighting.
    this.sources = new Map()
    for (const name of ASTEROID_MODELS) {
      const source = loader.loadAsync(`/models/intro/${name}.glb`).then(({ scene }) => {
        this.install(scene.clone(true), name)
        return scene
      })
      this.sources.set(name, source)
    }
    this.assetsReady = Promise.all([...this.sources].map(([name, source]) =>
      source.then(() => undefined).catch(error => console.warn(`Asteroid flyby unavailable: ${name}`, error))))
  }

  install(model, name) {
    model.traverse(mesh => {
      if (!mesh.isMesh) return
      this.resources.add(mesh.geometry)
      for (const material of [mesh.material].flat()) {
        this.resources.add(material)
        for (const value of Object.values(material)) if (value?.isTexture) this.resources.add(value)
      }
    })
    if (this.destroyed) { this.disposeResources(); return }
    model.updateMatrixWorld(true)
    const box = new THREE.Box3().setFromObject(model)
    const center = box.getCenter(new THREE.Vector3())
    const radius = box.getSize(new THREE.Vector3()).length() * 0.5
    model.scale.multiplyScalar(1 / Math.max(radius, 0.001))
    model.position.addScaledVector(center, -1 / Math.max(radius, 0.001))
    // Reuse geometry and maps; separate materials allow independent arrival fades.
    for (let i = 0; i < 2; i++) {
      const rock = new THREE.Group()
      const copy = model.clone(true)
      const materials = new Set()
      copy.traverse(mesh => {
        if (!mesh.isMesh) return
        const copies = [mesh.material].flat().map(source => {
          const material = source.clone()
          applyIntroSurface(material)
          material.transparent = true
          material.forceSinglePass = true
          materials.add(material)
          this.resources.add(material)
          return material
        })
        mesh.material = Array.isArray(mesh.material) ? copies : copies[0]
      })
      rock.add(copy)
      rock.name = `Flyby / ${name} / ${i}`
      rock.visible = false
      rock.userData.materials = materials
      this.root.add(rock)
      this.rocks.push(rock)
    }
  }

  spawn() {
    const available = this.rocks.filter(rock => !rock.visible)
    const rock = available[this.sequence % Math.max(1, available.length)]
    if (!rock) return
    const { camera, world } = this.experience
    const view = camera.instance
    const n = this.sequence++
    const radius = world.planetCore.bodyRadius || 1.65
    const depth = view.position.distanceTo(camera.focus) + radius * (1.65 + (n % 3) * .82)
    const halfHeight = Math.tan(THREE.MathUtils.degToRad(view.fov / 2)) * depth
    const halfWidth = halfHeight * view.aspect
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(view.quaternion)
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(view.quaternion)
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(view.quaternion)
    const sign = n % 2 ? -1 : 1
    const lane = [0.48, -0.42, 0.12, -0.68, 0.72, -0.12][n % 6]
    const span = halfWidth * 1.18
    rock.userData.flight = {
      age: 0,
      crossingRate: 1 + .105 * Math.sin(n * 2.37),
      origin: view.position.clone().addScaledVector(forward, depth)
        .addScaledVector(right, -span * sign).addScaledVector(up, halfHeight * lane),
      velocity: right.multiplyScalar(2 * span * sign / ASTEROID_CROSSING)
        .addScaledVector(up, halfHeight * (n % 3 - 1) * 0.15 / ASTEROID_CROSSING),
      // Mostly transverse axes expose changing facets and silhouettes, rather
      // than a barely visible roll around the viewer's sight line.
      axis: new THREE.Vector3(Math.cos(n * 2.4), Math.sin(n * 2.4), 0.28)
        .normalize().applyQuaternion(view.quaternion),
      rotation: new THREE.Quaternion().setFromEuler(new THREE.Euler(n * 1.7, n * 0.9, n * 2.1)),
      speed: (.73 - (n % 3) * .12) * (n % 2 ? -1 : 1),
    }
    rock.scale.setScalar(THREE.MathUtils.clamp(halfHeight * (0.028 + (n % 3) * 0.009), 0.09, 0.24))
    rock.visible = true
  }

  reset() {
    this.clock = 0
    this.nextSpawn = 0.8
    this.root.visible = false
    this.rocks.forEach(rock => { rock.visible = false; rock.userData.flight = null })
  }

  update() {
    if (this.destroyed) return
    const e = this.experience
    if (!e.ready || e.intro?.active || this.motion.matches
      || e.navigation.progress > 0.001 || e.navigation.targetProgress > 0.001) {
      if (this.clock || this.root.visible) this.reset()
      return
    }
    if (document.hidden || e.contactPanel?.isOpen || e.explorePanel?.isOpen) return
    const dt = Math.min(e.time.delta, 64) / 1000
    this.clock += dt
    if (this.clock >= this.nextSpawn) {
      this.spawn()
      this.nextSpawn = this.clock + ASTEROID_INTERVAL
    }
    this.root.visible = true
    this.rocks.forEach(rock => {
      const flight = rock.userData.flight
      if (!rock.visible || !flight) return
      flight.age += dt * flight.crossingRate
      if (flight.age >= ASTEROID_LIFETIME) { rock.visible = false; return }
      rock.position.copy(flight.origin).addScaledVector(flight.velocity, flight.age)
      rock.quaternion.setFromAxisAngle(flight.axis, flight.age * flight.speed).multiply(flight.rotation)
      const opacity = THREE.MathUtils.smoothstep(flight.age, 0, 2 / MOTION_SPEED)
        * (1 - THREE.MathUtils.smoothstep(flight.age, ASTEROID_LIFETIME - 3 / MOTION_SPEED, ASTEROID_LIFETIME))
      rock.userData.materials.forEach(material => { material.opacity = opacity })
    })
  }

  disposeResources() { this.resources.forEach(resource => resource.dispose()); this.resources.clear() }

  destroy() {
    this.destroyed = true
    this.root.removeFromParent()
    this.root.clear()
    this.sources?.clear()
    this.disposeResources()
    this.rocks = []
  }
}
