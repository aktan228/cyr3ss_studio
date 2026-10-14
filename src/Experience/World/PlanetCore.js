import * as THREE from 'three'
import { createHexShell } from './HexShell.js'
import { createPlanetLogo } from './PlanetLogo.js'
import SurfaceScanner from '../../UI/SurfaceScanner.js'
import Experience from '../Experience.js'
import ElectricCore from './ElectricCore.js'
import EnergyLeaks from './EnergyLeaks.js'

export default class PlanetCore {
  constructor() {
    this.experience = new Experience()
    this.scene = this.experience.scene
    this.time = this.experience.time

    this.group = new THREE.Group()
    this.scene.add(this.group)

    // Model elements
    this.model = null
    this.plates = []
    this.coreMesh = null

    this.setHexShell()
    this.setInteraction()
    this.scanner = new SurfaceScanner(this.experience)
    this.setBrandMedallion()
    this.setOrbitingDebris()
  }

  setHexShell() {
    const shell = createHexShell()
    this.model = shell.group
    // Five of 150 hexagons: 3.3%, rounded to whole tiles, away from the C3 badge.
    const directions = [
      new THREE.Vector3(-0.48, 0.50, 0.72), new THREE.Vector3(0.955, 0.0, 0.295),
      new THREE.Vector3(-0.20, -0.60, -0.78), new THREE.Vector3(0.65, 0.45, -0.61),
      new THREE.Vector3(-0.62, 0.35, -0.70),
    ].map(direction => direction.normalize())
    const removed = new Set()
    const leakNormals = directions.map(direction => {
      const candidates = shell.tiles.filter(tile => tile.userData.sides === 6 && tile.userData.normal.z < 0.86 && !removed.has(tile))
      const tile = candidates.reduce((nearest, candidate) =>
        candidate.userData.normal.dot(direction) > nearest.userData.normal.dot(direction) ? candidate : nearest)
      removed.add(tile)
      tile.removeFromParent()
      tile.geometry.dispose()
      return tile.userData.normal.clone()
    })
    this.plates = shell.tiles.filter(tile => !removed.has(tile))
    // Only two rear openings emit energy; both openings visible from home stay quiet.
    this.energyLeaks = new EnergyLeaks(leakNormals.filter((normal, index) => index === 2 || index === 4))
    this.group.add(this.energyLeaks.group)
    this.shellMaterials = shell.materials
    this.group.add(this.model)
    this.electricCore = new ElectricCore()
    this.coreMesh = this.electricCore.mesh
    this.group.add(this.electricCore.group)
  }

  setInteraction() {
    this.pointer = new THREE.Vector2()
    this.raycaster = new THREE.Raycaster()
    this.hitPoint = new THREE.Vector3()
    this.hoverNormal = new THREE.Vector3()
    this.hoverSphere = new THREE.Sphere(new THREE.Vector3(), 1.65)
    this.pointerActive = false
    this.touchUntil = 0
    this.lastActivity = this.time.elapsed
    this.idleBlend = 0
    this.waveTime = 0
    this.waveAxis = new THREE.Vector3(0.55, 0.8, 0.24).normalize()
    this.onActivity = () => { this.lastActivity = this.time.elapsed }
    this.motionPreference = matchMedia('(prefers-reduced-motion: reduce)')
    this.onPointer = event => {
      this.onActivity()
      if (event.target !== this.experience.canvas || !this.experience.ready) {
        this.pointerActive = false
        return
      }
      const rect = this.experience.canvas.getBoundingClientRect()
      this.pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, -(event.clientY - rect.top) / rect.height * 2 + 1)
      this.pointerActive = true
      this.pointerType = event.pointerType
      if (event.pointerType !== 'mouse') this.touchUntil = 0
    }
    this.onPointerEnd = event => {
      if (event.pointerType !== 'mouse') this.touchUntil = this.time.elapsed + 650
    }
    this.onPointerLeave = () => { this.pointerActive = false }
    window.addEventListener('pointermove', this.onPointer, { passive: true })
    this.experience.canvas.addEventListener('pointerdown', this.onPointer, { passive: true })
    window.addEventListener('pointerup', this.onPointerEnd, { passive: true })
    window.addEventListener('wheel', this.onActivity, { passive: true })
    window.addEventListener('keydown', this.onActivity)
    this.experience.canvas.addEventListener('pointerleave', this.onPointerLeave)
    window.addEventListener('blur', this.onPointerLeave)
    window.addEventListener('pointercancel', this.onPointerLeave)
  }

  updateTiles() {
    if (this.pointerType !== 'mouse' && this.touchUntil && this.time.elapsed > this.touchUntil) {
      this.pointerActive = false
      this.touchUntil = 0
    }
    let hit = false
    if (this.pointerActive && this.experience.ready) {
      this.raycaster.setFromCamera(this.pointer, this.experience.camera.instance)
      hit = this.raycaster.ray.intersectSphere(this.hoverSphere, this.hitPoint) !== null
      if (hit) this.hoverNormal.copy(this.hitPoint).normalize()
    }
    const dt = Math.min(this.time.delta, 64) / 1000
    const camera = this.experience.camera
    const cameraMoving = camera.isDragging || Math.abs(camera.angularVelocity.x) > 0.001
      || Math.abs(camera.angularVelocity.y) > 0.001 || Math.abs(camera.distance - camera.targetDistance) > 0.015
    if (!this.experience.ready || cameraMoving) this.lastActivity = this.time.elapsed
    const idle = this.experience.ready && !this.motionPreference.matches
      && this.time.elapsed - this.lastActivity > 2000
    this.idleBlend += ((idle ? 1 : 0) - this.idleBlend) * (1 - Math.exp(-dt * (idle ? 1.2 : 4)))
    if (!this.motionPreference.matches) this.waveTime += dt
    let selected = null
    let strongest = 0
    for (const tile of this.plates) {
      const state = tile.userData
      const distance = hit ? state.normal.distanceTo(this.hoverNormal) : 1
      // Preserve a clear, stable area under the C3 medallion.
      const beneathLogo = state.normal.z > 0.935
      const influence = !beneathLogo && hit ? 1 - THREE.MathUtils.smoothstep(distance, 0.10, 0.43) : 0
      // A broad travelling crest moves along the sphere, rather than random jitter.
      const wavePhase = state.normal.dot(this.waveAxis) * 7.5 - this.waveTime * 1.15
      const crest = Math.pow(0.5 + 0.5 * Math.sin(wavePhase), 3)
      const logoMask = 1 - THREE.MathUtils.smoothstep(state.normal.z, 0.86, 0.935)
      const idleLift = this.motionPreference.matches ? 0 : 0.12 * crest * this.idleBlend * logoMask
      const target = influence * (this.motionPreference.matches ? 0.16 : 0.58) + idleLift * (1 - influence)
      if (influence > strongest) { strongest = influence; selected = tile }
      if (this.motionPreference.matches) {
        state.lift = target
        state.velocity = 0
      } else {
        // Exact critically damped response: gentle acceleration, no oscillation,
        // and the same timing across different frame rates.
        const frequency = target > state.lift ? 6 : 5
        const displacement = state.lift - target
        const coefficient = state.velocity + frequency * displacement
        const decay = Math.exp(-frequency * dt)
        state.lift = THREE.MathUtils.clamp(target + (displacement + coefficient * dt) * decay, 0, 0.64)
        state.velocity = (state.velocity - frequency * coefficient * dt) * decay
      }
      tile.position.copy(state.rest).addScaledVector(state.normal, state.lift)
    }
    this.scanner.update(selected)
  }

  setBrandMedallion() {
    const logo = createPlanetLogo()
    this.medallion = logo.group
    this.logoMaterials = logo.materials
    this.group.add(this.medallion)
  }

  setLogoReveal(progress) {
    this.medallion.visible = progress > 0.005
    this.logoMaterials.forEach(material => {
      material.opacity = progress
      material.depthWrite = progress > 0.95
      material.emissiveIntensity = material.userData.restEmission * progress
    })
  }

  setOrbitingDebris() {
    this.debrisCount = 16
    this.debrisGroup = new THREE.Group()
    this.group.add(this.debrisGroup)

    const debrisMat = new THREE.MeshStandardMaterial({
      color: 0x0a0e16,
      roughness: 0.35,
      metalness: 0.8,
      flatShading: true,
    })

    this.debrisMeshes = []

    for (let i = 0; i < this.debrisCount; i++) {
      const size = 0.035 + Math.random() * 0.08
      const geo = new THREE.DodecahedronGeometry(size, 0)
      const mesh = new THREE.Mesh(geo, debrisMat)

      const dist = 2.1 + Math.random() * 0.85
      const angle = (i / this.debrisCount) * Math.PI * 2
      const yOffset = (Math.random() - 0.5) * 0.9

      mesh.position.set(
        Math.cos(angle) * dist,
        yOffset,
        Math.sin(angle) * dist
      )

      mesh.userData = {
        speed: 0.0025 + Math.random() * 0.0035,
        angle: angle,
        dist: dist,
        rotSpeed: (Math.random() - 0.5) * 0.02,
      }

      this.debrisGroup.add(mesh)
      this.debrisMeshes.push(mesh)
    }
  }

  update() {
    if (document.hidden || !this.group.visible) return
    this.energyLeaks.update(this.time.delta, this.motionPreference.matches, this.electricCore.reveal)
    if (this.experience.navigation?.transitioning || this.experience.navigation?.index === 1) {
      this.pointerActive = false
      this.scanner.update(null)
      return
    }
    this.updateTiles()

    this.electricCore.update(this.time.delta, this.motionPreference.matches)

    // Orbiting debris drifts gently
    for (const debris of this.debrisMeshes) {
      debris.userData.angle += debris.userData.speed
      debris.position.x = Math.cos(debris.userData.angle) * debris.userData.dist
      debris.position.z = Math.sin(debris.userData.angle) * debris.userData.dist
      debris.rotation.x += debris.userData.rotSpeed
      debris.rotation.y += debris.userData.rotSpeed
    }
  }
  destroy() {
    this.scanner.destroy()
    window.removeEventListener('pointermove', this.onPointer)
    this.experience.canvas.removeEventListener('pointerdown', this.onPointer)
    window.removeEventListener('pointerup', this.onPointerEnd)
    window.removeEventListener('wheel', this.onActivity)
    window.removeEventListener('keydown', this.onActivity)
    this.experience.canvas.removeEventListener('pointerleave', this.onPointerLeave)
    window.removeEventListener('blur', this.onPointerLeave)
    window.removeEventListener('pointercancel', this.onPointerLeave)
    this.group.traverse(child => {
      if (child.isMesh || child.isPoints) child.geometry.dispose()
    })
    this.shellMaterials.forEach(material => material.dispose())
    this.electricCore.disposeMaterials()
    this.energyLeaks.disposeMaterials()
    this.logoMaterials.forEach(material => material.dispose())
    this.debrisMeshes[0]?.material.dispose()
    this.scene.remove(this.group)
  }

}
