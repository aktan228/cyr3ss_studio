import * as THREE from 'three'
import { buildShardOutlines } from './ShardOutline.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import Experience from '../Experience.js'
import { Config } from '../Config.js'
import { applyRockSurface, mineralField } from './RockSurface.js'
import { createFractureUniforms, applyFractureMotion, fracturePhases, assignBurstExits } from './FractureMotion.js'
import { createFloatingGlyph, createHomeHologram } from './HomeSign.js'
import { markFractureEdges } from './RiftPlates.js'
import { createRift } from './RiftSurface.js'
import PlanetBurst from './PlanetBurst.js'
import { applyPlanetFissure, createFissureUniforms } from './PlanetFissure.js'
import { createPlanetChips } from './PlanetChips.js'
import { seatShardSign } from './ShardSign.js'

// Temporarily disabled at the author's request; leave sign helpers intact for easy restoration.
const SHOW_SHARD_SIGNS = false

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
    this.homeHologram = createHomeHologram(this.experience.camera.homeQuaternion, this.framingRadius, this.experience.canvas)
    this.group.add(this.homeHologram.group)
    this.fissureUniforms = createFissureUniforms(this.framingRadius, this.experience.camera.homeQuaternion)
    this.burst = new PlanetBurst(this.framingRadius, this.experience.sizes.width < 768, this.experience.camera.homeQuaternion)
    this.group.add(this.burst.group)
    this.destroyed = false
    this.fractureUniforms = createFractureUniforms()
    this.field = mineralField()
    this.interiorHeat = { value: 0 }
    this.shardVeins = { value: 0 }
    this.remainderOpacity = { value: 1 }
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
            // Cloned by both the lifting plates and the exposed outer shards.
            // Keep the sign of the glTF tangent-space Y component.
            material.normalScale.multiplyScalar(Config.optics.bumpIntensity)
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
      this.homeCrustCompile = body.material.onBeforeCompile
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
    const source = this.body.material
    const crust = source.clone()
    // Share the baked exterior while keeping the original fragment emission.
    crust.onBeforeCompile = this.homeCrustCompile
    crust.customProgramCacheKey = source.customProgramCacheKey
    applyFractureMotion(crust, this.fractureUniforms)
    const interior = new THREE.MeshStandardMaterial({ color: 0xaaa69f, roughness: 0.96, metalness: 0.05, emissive: 0x000000 })
    interior.userData.revealEmission = 0
    applyRockSurface(interior, { glow: true, heat: this.interiorHeat, veins: this.shardVeins })
    applyFractureMotion(interior, this.fractureUniforms)
    const remainder = source.clone()
    remainder.onBeforeCompile = shader => {
      this.homeCrustCompile.call(remainder, shader)
      shader.uniforms.uRemainderOpacity = this.remainderOpacity
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uRemainderOpacity;')
        .replace('#include <clipping_planes_fragment>', `
          #include <clipping_planes_fragment>
          float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          if (noise >= uRemainderOpacity) discard;
        `)
    }
    remainder.customProgramCacheKey = () => 'planet-crust-dispersal-v2'
    for (const material of [crust, remainder]) applyPlanetFissure(material, this.fissureUniforms)
    for (const material of [crust, interior, remainder]) this.materials.add(material)
    const signSurfaces = []
    this.fractureAsset.traverse(mesh => {
      if (!mesh.isMesh) return
      const { name } = mesh.material
      mesh.material.dispose()
      if (name.includes('Remainder')) {
        mesh.material = remainder
        const params = mesh.geometry.getAttribute('_fracture_params')
        if (params) {
          mesh.geometry.setAttribute('fractureParams', params)
          markFractureEdges(mesh.geometry)
        }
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
        this.outerMesh = mesh
        this.outerGeometry = mesh.geometry
        markFractureEdges(this.outerGeometry)
      }
      mesh.frustumCulled = false
    })
    this.fractureAsset.quaternion.copy(this.body.quaternion)
    this.model.add(this.fractureAsset)
    const home = this.experience.camera.homeQuaternion
    this.rift = createRift(this.body, home, this.experience.canvas, this.field, {
      fractureAsset: this.fractureAsset,
      outerMesh: this.outerMesh,
      remainderMesh: this.remainderMesh,
      cutMesh: this.cutMesh,
      fissureUniforms: this.fissureUniforms,
      fractureUniforms: this.fractureUniforms,
    })
    for (const material of this.rift.materials || []) this.materials.add(material)
    this.rift.bindFragments([crust, interior, remainder])
    this.fissureUniforms.uFissureTouch.value = this.rift.touch
    this.chips = createPlanetChips(this.body, this.outerGeometry, this.rift.exitFrame, this.experience.sizes.width < 768)
    this.body.material.visible = false
    this.shardCenters = []
    this.shardAxes = []
    this.shardFrames = []
    this.shardSigns = []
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
      if (SHOW_SHARD_SIGNS && id > 0) {
        const axis = new THREE.Vector3().fromBufferAttribute(axes, i)
        this.addShardSign(id, this.shardCenters[id], axis, frame, signSurfaces)
      }
    }
    this.shardOutlines = buildShardOutlines(signSurfaces, this.shardCenters)
    const openingOrigin = this.fractureUniforms.uOpeningOrigin.value
    for (const center of this.shardCenters) openingOrigin.addScaledVector(center, 1 / this.shardCenters.length)
    this.fracturesReady = true
    this.setFracture(this.fractureProgress)
    this.setReveal(this.reveal)
  }

  addShardSign(id, center, axis, frame, surfaces) {
    const { mesh } = createFloatingGlyph(id - 1)
    if (!seatShardSign(mesh.geometry, surfaces, id, frame)) {
      mesh.geometry.dispose()
      mesh.material.forEach(material => material.dispose())
      return
    }
    mesh.name = id === 1 ? 'Mounted C' : 'Mounted 3'
    mesh.position.set(0, 0, 0)
    // Feed the glyph through the very same rigid transform as its fragment.
    const parameters = {
      fractureCenter: center.toArray(),
      fractureAxis: axis.toArray(),
      fractureParams: [0, 0, id],
    }
    const vertexCount = mesh.geometry.getAttribute('position').count
    for (const [name, value] of Object.entries(parameters)) {
      const attribute = new THREE.Float32BufferAttribute(new Float32Array(vertexCount * 3), 3)
      for (let i = 0; i < vertexCount; i++) attribute.setXYZ(i, ...value)
      mesh.geometry.setAttribute(name, attribute)
    }
    for (const material of mesh.material) applyFractureMotion(material, this.fractureUniforms)
    mesh.frustumCulled = false
    this.shardSigns.push(mesh)
    this.fractureAsset.add(mesh)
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
      const rotation = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(localView, origin, up))
        .multiply(this.shardFrames[index])
      const length = Math.hypot(rotation.x, rotation.y, rotation.z)
      const angle = (rotation.w < 0 ? -2 : 2) * Math.atan2(length, Math.abs(rotation.w))
      if (length < 1e-6) turns[index].set(0, 1, 0, 0)
      else turns[index].set(rotation.x / length, rotation.y / length, rotation.z / length, angle)
    })
    const exits = worldExits.map(exit => exit.clone().applyMatrix4(inverse))
    assignBurstExits(this.shardCenters, exits, targets).forEach((exit, index) =>
      this.fractureUniforms.uBurstTargets.value[index].copy(exit))
  }

  setQuality(density) {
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
    this.homeHologram.setState(this.reveal, p)
    const heat = smooth(p, 0.02, 0.41) * (1 - smooth(p, 0.44, 0.96))
    const reduced = this.motionPreference.matches
    this.fissureUniforms.uFissureOpen.value = smooth(p, 0.22, 0.43) * cooling
    this.fissureUniforms.uFissureWeb.value = smooth(p, 0.015, 0.34) * cooling
    this.fissureUniforms.uFissureHeat.value = heat * (reduced ? 0.4 : 1)
    this.interiorHeat.value = (.22 + .08 * smooth(p, .10, .38)) * (1 - smooth(p, .46, .71))
    this.shardVeins.value = .18 + .82 * smooth(p, .52, .90)
    this.remainderOpacity.value = 1 - smooth(p, 0.41, 0.50)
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
    this.fractureAsset.visible = this.rift.setProgress(p)
    this.body.visible = p < .82
    const signOpacity = THREE.MathUtils.smoothstep(this.fractureProgress, 0.75, 0.88)
    for (const sign of this.shardSigns) {
      sign.visible = signOpacity > 0
      for (const material of sign.material) material.opacity = signOpacity
    }
  }

  setReveal(progress) {
    this.reveal = THREE.MathUtils.clamp(progress, 0, 1)
    this.homeHologram.setState(this.reveal, this.fractureProgress)
    for (const material of this.materials) {
      if (material.userData.revealColor) material.color.copy(material.userData.revealColor).multiplyScalar(this.reveal)
      if (material.userData.revealEmission !== undefined) material.emissiveIntensity = material.userData.revealEmission * this.reveal
    }
  }

  update() {
    this.burst.faceView(this.experience.camera.instance, this.experience.sizes.pixelRatio,
      this.experience.navigation?.burstImpact ?? 0)
    if (!this.body || !this.experience.ready || this.experience.intro?.active || document.hidden || this.motionPreference.matches) {
      this.homeHologram?.update(0)
      return
    }
    const dt = Math.min(this.experience.time.delta, 64) / 1000
    const { camera, contactPanel, explorePanel } = this.experience
    const hoverCamera = camera.isDragging || contactPanel?.isOpen || explorePanel?.isOpen ? null : camera.instance
    this.homeHologram?.update(dt, hoverCamera, this.body)
    if (this.fractureProgress === 0 && !contactPanel?.isOpen && !explorePanel?.isOpen) {
      this.rift?.update(dt, hoverCamera)
      this.body.rotation.y = (this.body.rotation.y + dt * 0.002) % (Math.PI * 2)
      this.fractureAsset?.quaternion.copy(this.body.quaternion)
    }
    if (this.fractureAsset?.visible) this.fractureUniforms.uIdleTime.value += dt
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
    this.homeHologram.dispose()
    this.field?.dispose()
    this.burst.dispose()
    this.disposeModel()
    this.group.removeFromParent()
  }
}
