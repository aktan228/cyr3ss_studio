import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import Experience from '../Experience.js'
import { Config } from '../Config.js'
import { applyRockSurface } from './RockSurface.js'
import CrackingShell, { SHARD_HANDOFF_START, shardHandoff } from './CrackingShell.js'
import { shardRouteReveal } from './JourneyWarp.js'
import { createFractureUniforms, applyFractureMotion, fracturePhases, assignShardTargets } from './FractureMotion.js'
import { createHomeSign } from './HomeSign.js'
import PlanetBurst from './PlanetBurst.js'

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
    this.homeSign = createHomeSign(this.experience.camera.homeQuaternion, this.framingRadius)
    this.group.add(this.homeSign.group)
    this.burst = new PlanetBurst(this.framingRadius, this.experience.sizes.width < 768)
    this.group.add(this.burst.group)
    this.destroyed = false
    this.fractureUniforms = createFractureUniforms()
    this.interiorHeat = { value: 0.31 }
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
          if (mesh.name === 'Imported_Planet') {
            material.emissive.set(Config.colors.cyr3sBlue)
            // Keep the baked crack brightness, replacing its purple hue with brand blue.
            material.onBeforeCompile = shader => {
              const emission = THREE.ShaderChunk.emissivemap_fragment.replace(
                'totalEmissiveRadiance *= emissiveColor.rgb;',
                'totalEmissiveRadiance *= max(emissiveColor.r, max(emissiveColor.g, emissiveColor.b));'
              )
              shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', emission)
            }
            material.customProgramCacheKey = () => 'planet-brand-blue-cracks-v1'
          }
          material.side = mesh.name === 'Imported_Orbital_Debris' ? THREE.DoubleSide : THREE.FrontSide
          if (material.isMeshBasicMaterial) material.userData.revealColor = material.color.clone()
          if ('emissiveIntensity' in material) material.userData.revealEmission = material.emissiveIntensity
          this.materials.add(material)
          for (const value of Object.values(material)) {
            if (value?.isTexture) value.anisotropy = Math.min(4, this.experience.renderer.instance.capabilities.getMaxAnisotropy())
          }
        }
      })
      this.crustCompile = body.material.onBeforeCompile
      this.crustProgramKey = body.material.customProgramCacheKey
      body.material.onBeforeCompile = shader => {
        this.crustCompile.call(body.material, shader)
        shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_begin>', `
          totalEmissiveRadiance *= 0.21;
          #include <lights_fragment_begin>
        `)
      }
      body.material.customProgramCacheKey = () => 'planet-home-crust-muted-cracks-v1'
      this.prepareFractures()
      this.setReveal(this.reveal)
    }, undefined, error => { console.error('Unable to load assets/planet.blend export:', error) })
    const mobile = this.experience.sizes.width < 768
    new GLTFLoader(this.experience.loadingManager).load(`/models/planet-cracking-shell${mobile ? '-mobile' : ''}.glb`, gltf => {
      this.crackingAsset = gltf.scene
      if (this.destroyed) {
        this.crackingAsset.traverse(mesh => { if (mesh.isMesh) { mesh.geometry.dispose(); mesh.material.dispose() } })
        return
      }
      this.prepareFractures()
    }, undefined, error => { console.error('Unable to load cracking shell:', error) })
    new GLTFLoader(this.experience.loadingManager).load(`/models/planet-eroding-shards${mobile ? '-mobile' : ''}.glb`, gltf => {
      this.fractureAsset = gltf.scene
      if (this.destroyed) {
        this.fractureAsset.traverse(mesh => { if (mesh.isMesh) { mesh.geometry.dispose(); mesh.material.dispose() } })
        return
      }
      this.prepareFractures()
    }, undefined, error => { console.error('Unable to load crack-guided fragments:', error) })
  }

  prepareFractures() {
    if (!this.body || !this.fractureAsset || !this.crackingAsset || this.fracturesReady) return
    const source = this.body.material
    const crust = source.clone()
    // Share the baked exterior while keeping the original fragment emission.
    crust.onBeforeCompile = this.crustCompile
    crust.customProgramCacheKey = this.crustProgramKey
    applyFractureMotion(crust, this.fractureUniforms)
    const interior = new THREE.MeshStandardMaterial({ color: 0xaaa69f, roughness: 0.96, metalness: 0.05, emissive: 0x000000 })
    interior.userData.revealEmission = 0
    applyRockSurface(interior, { glow: true, heat: this.interiorHeat })
    applyFractureMotion(interior, this.fractureUniforms)
    this.materials.add(crust)
    this.materials.add(interior)
    this.fractureAsset.traverse(mesh => {
      if (!mesh.isMesh) return
      const attributes = { fractureCenter: '_fracture_center', fractureAxis: '_fracture_axis', fractureParams: '_fracture_params', asteroidPosition: '_asteroid_position', asteroidNormal: '_asteroid_normal' }
      for (const [target, source] of Object.entries(attributes)) {
        const attribute = mesh.geometry.getAttribute(source)
        if (!attribute) throw new Error(`Missing fracture attribute: ${source}`)
        mesh.geometry.setAttribute(target, attribute)
        mesh.geometry.deleteAttribute(source)
      }
      const cut = mesh.material.name.includes('Interior')
      mesh.material.dispose()
      mesh.material = cut ? interior : crust
      if (cut) this.cutGeometry = mesh.geometry
      mesh.frustumCulled = false
    })
    this.model.add(this.fractureAsset)
    this.shardCenters = []
    const ids = this.cutGeometry.getAttribute('fractureParams')
    const centers = this.cutGeometry.getAttribute('fractureCenter')
    for (let i = 0; i < ids.count && this.shardCenters.filter(Boolean).length < 3; i++) {
      const id = Math.round(ids.getZ(i))
      if (!this.shardCenters[id]) this.shardCenters[id] = new THREE.Vector3().fromBufferAttribute(centers, i)
    }
    this.crackingShell = new CrackingShell(this.crackingAsset, source)
    this.model.add(this.crackingAsset)
    this.crackingShell.materials.forEach(material => this.materials.add(material))
    this.fracturesReady = true
    this.setFracture(this.fractureProgress)
    this.setReveal(this.reveal)
  }

  setFlightAxis(worldDirection) {
    this.model.updateWorldMatrix(true, false)
    const inverse = new THREE.Matrix4().copy(this.model.matrixWorld).invert()
    this.fractureUniforms.uFlightAxis.value.copy(worldDirection).transformDirection(inverse)
  }

  setShardTargets(worldCenters) {
    this.model.updateWorldMatrix(true, false)
    const inverse = new THREE.Matrix4().copy(this.model.matrixWorld).invert()
    const targets = worldCenters.map(center => center.clone().applyMatrix4(inverse))
    const assigned = assignShardTargets(this.shardCenters, targets)
    this.shardRouteOrder = assigned.map(target => targets.indexOf(target))
    this.fractureUniforms.uGuideShard.value = this.shardRouteOrder.indexOf(0)
    assigned.forEach((center, index) => this.fractureUniforms.uShardTargets.value[index].copy(center))
  }

  setJourneyVisibility(progress) {
    const order = this.shardRouteOrder ?? [0, 1, 2]
    this.fractureUniforms.uShardVisibility.value.set(...order.map(visit => shardRouteReveal(progress, visit)))
    this.fractureUniforms.uGuideStrength.value = THREE.MathUtils.smoothstep(progress, .28, .305)
      * (1 - THREE.MathUtils.smootherstep(progress, .40, .49))
  }

  setBurstTargets(worldCenters) {
    this.model.updateWorldMatrix(true, false)
    const inverse = new THREE.Matrix4().copy(this.model.matrixWorld).invert()
    const targets = worldCenters.map(center => center.clone().applyMatrix4(inverse))
    assignShardTargets(this.shardCenters, targets).forEach((center, index) => this.fractureUniforms.uBurstTargets.value[index].copy(center))
  }

  setFracture(progress) {
    this.fractureProgress = THREE.MathUtils.clamp(progress, 0, 1)
    const phases = fracturePhases(this.fractureProgress)
    this.fractureUniforms.uBreak.value = phases.separation
    this.interiorHeat.value = 0.31 + 0.69 * THREE.MathUtils.smoothstep(this.fractureProgress, 0.69, 0.9)
    this.fractureUniforms.uShardHandoff.value = shardHandoff(this.fractureProgress)
    this.fractureUniforms.uTurn.value = phases.turn
    this.fractureUniforms.uBurst.value = phases.burst
    this.fractureUniforms.uSpin.value = phases.spin
    this.fractureUniforms.uArrange.value = phases.arrangement
    const erosion = phases.erosion
    this.fractureUniforms.uErode.value = erosion
    this.crackingShell?.setProgress(this.fractureProgress)
    this.burst.setProgress(this.fractureProgress, this.motionPreference.matches)
    if (!this.fracturesReady) return
    this.body.visible = this.fractureProgress === 0
    this.fractureAsset.visible = this.fractureProgress > SHARD_HANDOFF_START
  }

  setReveal(progress) {
    this.reveal = THREE.MathUtils.clamp(progress, 0, 1)
    for (const material of this.materials) {
      if (material.userData.revealColor) material.color.copy(material.userData.revealColor).multiplyScalar(this.reveal)
      if (material.userData.revealEmission !== undefined) material.emissiveIntensity = material.userData.revealEmission * this.reveal
    }
  }

  update() {
    this.burst.faceView(this.experience.camera.instance, this.experience.sizes.pixelRatio)
    if (this.experience.ready) {
      const homeDistance = this.experience.navigation?.route?.homeDistance ?? this.experience.camera.distance
      const viewHeight = homeDistance * Math.tan(THREE.MathUtils.degToRad(Config.camera.fov / 2))
      this.homeSign.setDeparture(this.fractureProgress, viewHeight)
    }
    if (!this.body || !this.experience.ready || this.experience.intro?.active || document.hidden || this.motionPreference.matches) return
    const dt = Math.min(this.experience.time.delta, 64) / 1000
    if (this.fractureProgress === 0) {
      this.body.rotation.y = (this.body.rotation.y + dt * 0.006) % (Math.PI * 2)
      // Freeze the same orientation for the cracking shell when scroll starts.
      if (this.crackingAsset) this.crackingAsset.rotation.copy(this.body.rotation)
    }
    if (this.fractureAsset?.visible) this.fractureUniforms.uIdleTime.value += dt
  }

  disposeModel() {
    const geometries = new Set(), materials = new Set(), textures = new Set()
    this.model?.traverse(mesh => {
      if (!mesh.isMesh) return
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
    this.homeSign.dispose()
    this.burst.dispose()
    this.disposeModel()
    this.group.removeFromParent()
  }
}
