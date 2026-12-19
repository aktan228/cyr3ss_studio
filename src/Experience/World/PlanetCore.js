import * as THREE from 'three'
import { buildShardOutlines } from './ShardOutline.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import Experience from '../Experience.js'
import { Config } from '../Config.js'
import { applyRockSurface, applyCrustSurface, mineralField } from './RockSurface.js'
import { createFractureUniforms, applyFractureMotion, fracturePhases, assignBurstExits, advanceShardIdle } from './FractureMotion.js'
import { logoContours } from './HomeSign.js'
import { createPlanetEngraving, applyPlanetEngraving } from './PlanetEngraving.js'
import { markFractureEdges, sculptCrust } from './RiftPlates.js'
import { createRift } from './RiftSurface.js'
import PlanetBurst from './PlanetBurst.js'
import { applyPlanetFissure, createFissureUniforms } from './PlanetFissure.js'
import { createPlanetChips } from './PlanetChips.js'
import { shardInlayFrame } from './ShardSign.js'

export default class PlanetCore {
  constructor() {
    this.experience = new Experience()
    this.scene = this.experience.scene
    this.group = new THREE.Group()
    this.group.name = 'Imported_Blender_Planet'
    this.scene.add(this.group)
    this.motionPreference = matchMedia('(prefers-reduced-motion: reduce)')
    this.reveal = 0
    this.materials = new Set()
    this.framingRadius = 1.65
    this.bodyRadius = this.framingRadius
    this.homeTime = 0
    this.engravingStrength = { value: 1 }
    this.marks = {
      uInlayFrames: { value: [new THREE.Matrix4(), new THREE.Matrix4()] },
      uInlay: { value: new THREE.Vector3() },
    }
    this.fissureUniforms = createFissureUniforms(this.framingRadius, this.experience.camera.homeQuaternion)
    this.burst = new PlanetBurst(this.framingRadius, this.experience.sizes.width < 768, this.experience.camera.homeQuaternion)
    this.group.add(this.burst.group)
    this.destroyed = false
    this.fractureUniforms = createFractureUniforms()
    this.detail = { value: 1 }
    this.inspectLight = { value: new THREE.Vector4(0, 0, 1, 0) }
    this.interiorHeat = { value: 0 }
    this.shardVeins = { value: 0 }
    this.fractureProgress = 0
    new GLTFLoader(this.experience.loadingManager).load('/models/planet-runtime.glb', gltf => {
      this.model = gltf.scene
      if (this.destroyed) { this.disposeModel(); return }
      const rings = this.model.getObjectByName('Imported_Orbital_Rings')
      if (rings) {
        rings.removeFromParent()
        rings.geometry.dispose()
        for (const material of Array.isArray(rings.material) ? rings.material : [rings.material]) material.dispose()
      }
      this.group.add(this.model)
      const debris = this.model.getObjectByName('Imported_Orbital_Debris')
      if (debris) debris.visible = false
      // Preserve the view direction and roll authored in planet.blend.
      const sourceCamera = new THREE.Vector3(-0.22156131, 0.46563625, -3.79563856)
      const sourceUp = new THREE.Vector3(-0.60443091, 0.78721559, 0.12229037)
      const basis = new THREE.Matrix4().lookAt(sourceCamera, new THREE.Vector3(), sourceUp)
      this.model.quaternion.setFromRotationMatrix(basis).invert()
      this.model.updateMatrixWorld(true)
      const body = this.model.getObjectByName('Imported_Planet')
      this.body = body
      if (!body) {
        console.error('Imported planet is missing its central mesh')
        this.experience.loadingManager.itemError('/models/planet-runtime.glb')
        return
      }
      // Measure the actual rotated vertices, rather than the loose rotated
      // accessor box, so the hero really occupies its intended framing radius.
      const bounds = new THREE.Box3().setFromObject(body, true)
      const center = bounds.getCenter(new THREE.Vector3())
      const size = bounds.getSize(new THREE.Vector3())
      const scale = this.framingRadius * 2 / Math.max(size.x, size.y, size.z)
      this.model.scale.setScalar(scale)
      this.model.position.copy(center).multiplyScalar(-scale)
      body.updateWorldMatrix(true, false)
      // GLTFLoader's AABB-derived sphere is conservative (sqrt(3) too large
      // for this sphere). Measure the vertices for surface projection/depth.
      body.geometry.computeBoundingSphere()
      this.bodyRadius = body.geometry.boundingSphere.radius * body.matrixWorld.getMaxScaleOnAxis()
      this.model.traverse(mesh => {
        if (!mesh.isMesh) return
        const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
        for (const material of materials) {
          if (mesh.name === 'Imported_Planet') material.emissive.set(Config.colors.cyr3sBlue)
          material.side = mesh.name === 'Imported_Orbital_Debris' ? THREE.DoubleSide : THREE.FrontSide
          if (material.isMeshBasicMaterial) material.userData.revealColor = material.color.clone()
          if ('emissiveIntensity' in material) material.userData.revealEmission = material.emissiveIntensity
          this.materials.add(material)
          for (const value of Object.values(material)) {
            if (value?.isTexture) value.anisotropy = Math.min(4, this.experience.renderer.instance.capabilities.getMaxAnisotropy())
          }
        }
      })
      this.prepareFractures()
      this.setReveal(this.reveal)
    }, undefined, error => { console.error('Unable to load assets/planet.blend export:', error) })
    const mobile = this.experience.sizes.width < 768
    new GLTFLoader(this.experience.loadingManager).load(`/models/planet-route-shards${mobile ? '-mobile' : ''}.glb?v=massive-shards`, gltf => {
      this.fractureAsset = gltf.scene
      if (this.destroyed) {
        this.fractureAsset.traverse(mesh => { if (mesh.isMesh) { mesh.geometry.dispose(); mesh.material.dispose() } })
        return
      }
      this.prepareFractures()
    }, undefined, error => { console.error('Unable to load C3 fragments:', error) })
  }

  prepareFractures() {
    if (!this.body || !this.fractureAsset || this.fracturesReady) return
    const home = this.experience.camera.homeQuaternion
    const source = this.body.material
    const crust = source.clone(), remainder = source.clone()
    const interior = new THREE.MeshStandardMaterial({ roughness: .86, metalness: .065 })
    this.field = mineralField()
    this.engraving = createPlanetEngraving(this.body, home)
    for (const material of [crust, remainder]) {
      applyCrustSurface(material, this.field, this.detail, this.inspectLight)
      applyPlanetEngraving(material, this.engraving, this.engravingStrength, material === crust ? this.marks : null)
      applyPlanetFissure(material, this.fissureUniforms)
      this.materials.add(material)
    }
    applyFractureMotion(crust, this.fractureUniforms)
    applyRockSurface(interior, { glow: true, heat: this.interiorHeat, veins: this.shardVeins,
      field: this.field, detail: this.detail, inspect: this.inspectLight })
    applyFractureMotion(interior, this.fractureUniforms)
    const signSurfaces = []
    const toHome = home.clone().invert().multiply(this.body.getWorldQuaternion(new THREE.Quaternion()))
    this.fractureAsset.traverse(mesh => {
      if (!mesh.isMesh) return
      const { name } = mesh.material
      mesh.material.dispose()
      sculptCrust(mesh.geometry, this.body.geometry.boundingSphere.radius, toHome)
      if (name.includes('Remainder')) {
        mesh.material = remainder
        this.remainderMesh = mesh
        return
      }
      const attributes = { fractureCenter: '_fracture_center', fractureAxis: '_fracture_axis', fractureParams: '_fracture_params' }
      for (const [target, source] of Object.entries(attributes)) {
        const attribute = mesh.geometry.getAttribute(source)
        if (!attribute) throw new Error(`Missing fracture attribute: ${source}`)
        mesh.geometry.setAttribute(target, attribute)
        mesh.geometry.deleteAttribute(source)
      }
      const cut = name.includes('Interior')
      signSurfaces.push({ geometry: mesh.geometry, crust: !cut })
      mesh.material = cut ? interior : crust
      if (cut) {
        this.cutMesh = mesh
        this.cutGeometry = mesh.geometry
      } else {
        this.outerGeometry = mesh.geometry
        markFractureEdges(this.outerGeometry)
      }
      mesh.frustumCulled = false
    })
    this.fractureAsset.quaternion.copy(this.body.quaternion)
    this.model.add(this.fractureAsset)
    this.rift = createRift(this.body, home, this.experience.canvas, this.remainderMesh, this.field)
    this.engraving.uniforms.uEngravingTouch.value = this.rift.touch
    this.fissureUniforms.uFissureTouch.value = this.rift.touch
    this.chips = createPlanetChips(this.body, this.outerGeometry, this.rift.exitFrame, this.experience.sizes.width < 768)
    this.body.material.visible = false
    this.shardCenters = []
    this.shardAxes = []
    this.shardFrames = []
    const marks = logoContours()
    const ids = this.cutGeometry.getAttribute('fractureParams')
    const centers = this.cutGeometry.getAttribute('fractureCenter')
    const views = this.cutGeometry.getAttribute('_fracture_view')
    const ups = this.cutGeometry.getAttribute('_fracture_up')
    const axes = this.cutGeometry.getAttribute('fractureAxis')
    for (let i = 0; i < ids.count && this.shardCenters.filter(Boolean).length < 3; i++) {
      const id = Math.round(ids.getZ(i))
      if (this.shardCenters[id]) continue
      this.shardCenters[id] = new THREE.Vector3().fromBufferAttribute(centers, i)
      this.shardAxes[id] = new THREE.Vector3().fromBufferAttribute(axes, i).normalize()
      const view = new THREE.Vector3().fromBufferAttribute(views, i)
      const up = new THREE.Vector3().fromBufferAttribute(ups, i)
      const frame = new THREE.Matrix4().lookAt(view, new THREE.Vector3(), up)
      this.shardFrames[id] = new THREE.Quaternion().setFromRotationMatrix(frame).invert()
      if (id > 0) {
        const inlay = shardInlayFrame(marks[id - 1], signSurfaces, id, frame)
        if (inlay) {
          this.marks.uInlayFrames.value[id - 1].copy(inlay.modelToGlyph)
          this.marks.uInlay.value.setComponent(id, inlay.scale / this.body.geometry.boundingSphere.radius)
        }
      }
    }
    this.shardOutlines = buildShardOutlines(signSurfaces, this.shardCenters, this.shardFrames)
    const openingOrigin = this.fractureUniforms.uOpeningOrigin.value
    for (const center of this.shardCenters) openingOrigin.addScaledVector(center, 1 / this.shardCenters.length)
    this.fracturesReady = true
    this.setFracture(this.fractureProgress)
    this.setReveal(this.reveal)
  }

  setShardRoute(worldCenters, worldViews, worldExits, worldUp) {
    this.fractureAsset.updateWorldMatrix(true, false)
    const inverse = new THREE.Matrix4().copy(this.fractureAsset.matrixWorld).invert()
    const targets = this.fractureUniforms.uShardTargets.value
    const turns = this.fractureUniforms.uShardTurns.value
    const up = worldUp.clone().transformDirection(inverse)
    const origin = new THREE.Vector3()
    worldCenters.forEach((center, index) => targets[index].copy(center).applyMatrix4(inverse))
    worldViews.forEach((view, index) => {
      const localView = view.clone().transformDirection(inverse)
      const frame = new THREE.Matrix4().lookAt(localView, origin, up)
      if (index === 0 && this.rift) {
        this.rift.exitFrame.setFromMatrix4(frame)
        this.burst.group.quaternion.setFromRotationMatrix(frame)
          .premultiply(this.fractureAsset.getWorldQuaternion(new THREE.Quaternion()))
      }
      const rotation = new THREE.Quaternion().setFromRotationMatrix(frame).multiply(this.shardFrames[index])
      const length = Math.hypot(rotation.x, rotation.y, rotation.z)
      const angle = (rotation.w < 0 ? -2 : 2) * Math.atan2(length, Math.abs(rotation.w))
      if (length < 1e-6) turns[index].set(0, 1, 0, 0)
      else turns[index].set(rotation.x / length, rotation.y / length, rotation.z / length, angle)
    })
    const exits = worldExits.map(exit => exit.clone().applyMatrix4(inverse))
    assignBurstExits(this.shardCenters, exits, targets).forEach((exit, index) =>
      this.fractureUniforms.uBurstTargets.value[index].copy(exit))
  }

  setQuality(density, fine) {
    this.detail.value = fine ? 1 : 0
    const { points, rubble } = this.burst
    const grains = points.geometry
    grains.setDrawRange(0, Math.round(grains.attributes.position.count * density * 2 / 3))
    rubble.count = Math.round(rubble.instanceMatrix.count * density)
    if (this.chips) {
      const geometry = this.chips.mesh.geometry
      geometry.setDrawRange(0, Math.round(geometry.attributes.position.count * density))
    }
  }

  setFracture(progress) {
    this.fractureProgress = THREE.MathUtils.clamp(progress, 0, 1)
    const phases = fracturePhases(this.fractureProgress)
    this.fractureUniforms.uFissure.value = phases.fissure
    this.fractureUniforms.uBreak.value = phases.separation
    const p = this.fractureProgress
    const smooth = THREE.MathUtils.smootherstep
    const cooling = 1 - smooth(p, 0.44, 0.58)
    this.engravingStrength.value = 1 - smooth(p, .24, .44)
    this.marks.uInlay.value.x = smooth(p, .69, .88)
    const heat = smooth(p, 0.02, 0.41) * (1 - smooth(p, 0.44, 0.96))
    const reduced = this.motionPreference.matches
    this.fissureUniforms.uFissureOpen.value = smooth(p, 0.22, 0.43) * cooling
    this.fissureUniforms.uFissureWeb.value = smooth(p, 0.015, 0.34)
    this.fissureUniforms.uFissureHeat.value = heat * (reduced ? 0.4 : 1)
    const afterglow = smooth(p, .39, .54) * (1 - smooth(p, .54, .87))
    this.interiorHeat.value = .34 * smooth(p, .13, .41) * (1 - smooth(p, .46, .71)) + .095 * afterglow
    this.shardVeins.value = smooth(p, .58, .91)
    this.fractureUniforms.uTurn.value = phases.turn
    this.fractureUniforms.uBurst.value = phases.burst
    this.fractureUniforms.uSpin.value = phases.spin
    this.fractureUniforms.uArrange.value = phases.arrangement
    this.burst.setProgress(p, reduced)
    if (this.chips) {
      this.chips.progress.value = p
      this.chips.mesh.visible = !reduced && p > 0.14 && p < 0.88
      if (this.chips.mesh.visible) this.chips.resolution.value = this.experience.sizes.height * this.experience.sizes.pixelRatio
    }
    if (!this.fracturesReady) return
    this.cutMesh.visible = this.rift.setProgress(p)
    this.body.visible = p < .82
  }

  setReveal(progress) {
    this.reveal = THREE.MathUtils.clamp(progress, 0, 1)
    if (this.engraving) this.engraving.uniforms.uEngravingReveal.value = this.reveal
    for (const material of this.materials) {
      if (material.userData.revealColor) material.color.copy(material.userData.revealColor).multiplyScalar(this.reveal)
      if (material.userData.revealEmission !== undefined) material.emissiveIntensity = material.userData.revealEmission * this.reveal
    }
  }

  update() {
    this.burst.faceView(this.experience.camera.instance, this.experience.sizes.pixelRatio,
      this.experience.navigation?.burstImpact ?? 0)
    if (!this.body || !this.experience.ready || this.experience.intro?.active || document.hidden || this.motionPreference.matches) {
      return
    }
    const dt = Math.min(this.experience.time.delta, 64) / 1000
    const { camera, contactPanel, explorePanel } = this.experience
    const hoverCamera = camera.isDragging || contactPanel?.isOpen || explorePanel?.isOpen ? null : camera.instance
    if (this.fractureProgress === 0 && !contactPanel?.isOpen && !explorePanel?.isOpen) {
      this.rift?.update(dt, hoverCamera)
      this.homeTime = (this.homeTime || 0) + dt
      this.body.rotation.y = .053 * Math.sin(this.homeTime * .087)
      this.fractureAsset?.quaternion.copy(this.body.quaternion)
    }
    if (this.fractureAsset?.visible && this.fractureProgress > .78 && !contactPanel?.isOpen && !explorePanel?.isOpen) {
      advanceShardIdle(this.fractureUniforms, dt)
    }
  }

  disposeModel() {
    const geometries = new Set(), materials = new Set(), textures = new Set()
    this.model?.traverse(mesh => {
      if (!mesh.isMesh && !mesh.isPoints) return
      geometries.add(mesh.geometry)
      if (mesh.isInstancedMesh) mesh.dispose()
      for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        materials.add(material)
        for (const value of Object.values(material)) if (value?.isTexture) textures.add(value)
      }
    })
    geometries.forEach(geometry => geometry.dispose())
    textures.forEach(texture => texture.dispose())
    materials.forEach(material => material.dispose())
  }

  destroy() {
    this.destroyed = true
    this.rift?.dispose()
    this.engraving?.dispose()
    this.field?.dispose()
    this.burst.dispose()
    this.disposeModel()
    this.group.removeFromParent()
  }
}
