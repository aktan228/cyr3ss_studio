import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

export const FLYBY_INTERVAL = 11
export const FLIGHT_DURATION = 2.4
export const SHIP_LIFETIME = 8
export const TRAIL_LIFETIME = 1.05
const SEGMENTS = 64
const FORWARD = new THREE.Vector3(0, 0, 1)
const BANK_AXIS = new THREE.Vector3(0, 0, 1)

export const SHIP_STYLES = [
  { file: 'rnch01.glb', color: 0xef233c, accent: 0xffc928, direction: 1 },
  { file: 'ship-eta-2.glb', color: 0xffc928, accent: 0xef233c, direction: -1 },
]

// A flight's plane is captured once at launch, then remains fixed in space.
// Continue along the same line beyond the original viewport so users can follow it.
export function flightPoint(t, direction, span, target = new THREE.Vector3(), halfHeight = 1.5) {
  const x = (t * 2 - 1) * span * direction
  // Two parallel, straight diagonals flank C3, matching the user's sketch.
  // Scale the lane spacing with the view so portrait screens retain the layout.
  return target.set(x, x * 0.75 + direction * halfHeight * 0.68, 0)
}

export default class ShipFlybys {
  constructor(experience) {
    this.experience = experience
    this.root = new THREE.Group()
    this.root.name = 'HOME_Ship_Flybys'
    this.root.visible = false
    experience.scene.add(this.root)
    this.motion = matchMedia('(prefers-reduced-motion: reduce)')
    this.ships = []
    this.elapsed = 0
    this.nextFlight = 2.2
    this.nextShip = 0
    this.active = null
    this.destroyed = false
    this.point = new THREE.Vector3()
    this.tangent = new THREE.Vector3()
    this.previous = new THREE.Vector3()
    this.bank = new THREE.Quaternion()
    this.createTrail()

    // Decorative models do not hold up the main loader or its error state.
    const loader = new GLTFLoader()
    SHIP_STYLES.forEach((style, index) => {
      loader.load(`/models/ships/${style.file}`, gltf => {
        if (this.destroyed) { this.disposeModel(gltf.scene); return }
        const ship = this.prepareShip(gltf.scene, style)
        this.ships[index] = ship
        this.root.add(ship)
      }, undefined, error => console.warn(`Ship flyby unavailable: ${style.file}`, error))
    })
  }

  prepareShip(model, style) {
    // Keep the baked light/detail maps, recolour the neutral hull, and replace
    // the source's yellow/green emission with blue. Shared materials are edited once.
    const materials = new Set()
    model.traverse(mesh => {
      if (!mesh.isMesh) return
      mesh.castShadow = false
      mesh.receiveShadow = false
      for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        if (materials.has(material)) continue
        materials.add(material)
        // A subpixel cockpit does not need screen-space refraction. Imported
        // transmission otherwise renders the entire HOME scene again, resolves
        // a multisampled target and generates mipmaps on every flyby frame.
        if (material.isMeshPhysicalMaterial) material.transmission = 0
        const name = material.name.toLowerCase()
        if (/glass|window|cockpit/.test(name)) {
          material.color?.setHex(0x061a37)
          material.roughness = 0.18
        } else if (/glow|emiss|light|engine/.test(name)) {
          material.color?.setHex(0x168bff)
          material.emissive?.setHex(0x168bff)
          material.emissiveIntensity = 2
        } else {
          const color = /black|astromech/.test(name) ? 0x176bd6 : name === 'base-metal' ? style.accent : style.color
          material.color?.setHex(color)
          material.roughness = 0.44
          material.metalness = 0.32
          material.onBeforeCompile = shader => this.addPaintFill(shader)
          material.customProgramCacheKey = () => 'cyr3s-flyby-fill-v1'
          if (name === 'skin') this.recolorBakedHull(material, style)
          if (name === 'metal-procedural') this.recolorPanelHull(material)
        }
      }
    })
    model.updateMatrixWorld(true)
    const bounds = new THREE.Box3().setFromObject(model)
    const size = bounds.getSize(new THREE.Vector3())
    const center = bounds.getCenter(new THREE.Vector3())
    const scale = 0.35 / Math.max(size.x, size.y, size.z)
    model.scale.multiplyScalar(scale)
    model.position.addScaledVector(center, -scale)
    const ship = new THREE.Group()
    ship.name = `Flyby_${style.file}`
    ship.add(model)
    ship.visible = false

    const engineMaterial = new THREE.MeshBasicMaterial({
      color: 0x53baff, transparent: true, opacity: 0.85,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    })
    const engine = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), engineMaterial)
    engine.position.set(0, 0, -0.14)
    engine.scale.set(1, 0.7, 2.8)
    ship.add(engine)
    ship.scale.setScalar(0.5)
    const paint = new Set()
    ship.traverse(mesh => {
      if (!mesh.isMesh) return
      for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        if (paint.has(material)) continue
        paint.add(material)
        material.userData.flybyOpacity = material.opacity
        material.transparent = true
        // Preserve both sides and the final opacity fade without rendering
        // every imported DoubleSide surface twice (back, then front).
        material.forceSinglePass = true
      }
    })
    ship.userData.paint = paint
    return ship
  }

  addPaintFill(shader) {
    // Local material fill keeps miniature paint readable on the shadow side.
    // Scene lights would also brighten HOME, even with separate object layers.
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      outgoingLight += diffuseColor.rgb * 0.65;
      #include <opaque_fragment>
    `)
  }

  recolorPanelHull(material) {
    material.color.setHex(0xffffff)
    material.onBeforeCompile = shader => {
      this.addPaintFill(shader)
      shader.vertexShader = `varying vec3 vPaintPosition;\n${shader.vertexShader}`
      shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        vPaintPosition = position;
      `)
      shader.fragmentShader = `varying vec3 vPaintPosition;\n${shader.fragmentShader}`
      shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
        #include <color_fragment>
        float x = abs(vPaintPosition.x);
        float stripe = smoothstep(0.38, 0.43, x) * (1.0 - smoothstep(0.9, 0.95, x));
        float bluePanel = max(smoothstep(1.2, 1.4, x), 1.0 - smoothstep(0.08, 0.12, x));
        float detail = max(max(diffuseColor.r, diffuseColor.g), diffuseColor.b);
        vec3 paint = mix(vec3(0.86, 0.017, 0.047), vec3(1.0, 0.58, 0.018), stripe);
        paint = mix(paint, vec3(0.008, 0.15, 0.67), bluePanel);
        diffuseColor.rgb = paint * (0.5 + sqrt(detail) * 0.5);
      `)
    }
    material.customProgramCacheKey = () => 'cyr3s-ranch-tricolor-v1'
  }

  recolorBakedHull(material, style) {
    // This ship has one baked hull atlas rather than separate paint materials.
    // Remap its original yellow panels and dark sections without discarding detail.
    material.color.setHex(0xffffff)
    material.emissive.setHex(0x176bd6)
    material.emissiveIntensity = 0.16
    material.onBeforeCompile = shader => {
      this.addPaintFill(shader)
      shader.uniforms.uHullColor = { value: new THREE.Color(style.color) }
      shader.uniforms.uPanelColor = { value: new THREE.Color(style.accent) }
      shader.fragmentShader = `uniform vec3 uHullColor;\nuniform vec3 uPanelColor;\n${shader.fragmentShader}`
      shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
        #include <color_fragment>
        float brightness = max(max(diffuseColor.r, diffuseColor.g), diffuseColor.b);
        float painted = smoothstep(0.025, 0.16, brightness);
        float originalPanel = smoothstep(0.018, 0.13, min(diffuseColor.r, diffuseColor.g) - diffuseColor.b);
        vec3 paint = mix(vec3(0.008, 0.07, 0.5), mix(uHullColor, uPanelColor, originalPanel), painted);
        diffuseColor.rgb = paint * (0.42 + sqrt(brightness) * 0.58);
      `)
    }
    material.customProgramCacheKey = () => 'cyr3s-flyby-palette-v1'
  }

  createTrail() {
    const positions = new Float32Array((SEGMENTS + 1) * 2 * 3)
    const uvs = new Float32Array((SEGMENTS + 1) * 2 * 2)
    const alphas = new Float32Array((SEGMENTS + 1) * 2)
    const indices = []
    for (let i = 0; i <= SEGMENTS; i++) {
      uvs.set([0, i / SEGMENTS, 1, i / SEGMENTS], i * 4)
      if (i < SEGMENTS) {
        const a = i * 2
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
      }
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage))
    geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
    geometry.setAttribute('wakeAlpha', new THREE.BufferAttribute(alphas, 1).setUsage(THREE.DynamicDrawUsage))
    geometry.setIndex(indices)
    const material = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(0x329aff) } },
      vertexShader: `
        attribute float wakeAlpha;
        varying vec2 vUv;
        varying float vAlpha;
        void main() {
          vUv = uv; vAlpha = wakeAlpha;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 uColor;
        varying vec2 vUv;
        varying float vAlpha;
        void main() {
          float edge = abs(vUv.x * 2.0 - 1.0);
          float halo = exp(-edge * edge * 5.5) * (1.0 - smoothstep(0.65, 1.0, edge));
          float core = exp(-edge * edge * 100.0);
          gl_FragColor = vec4(uColor * (1.1 + core * 2.5), halo * vAlpha * 0.68);
        }`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending, toneMapped: false,
    })
    this.trail = new THREE.Mesh(geometry, material)
    this.trail.name = 'Blue_Engine_Wake'
    this.trail.frustumCulled = false
    this.trail.visible = false
    this.root.add(this.trail)
  }

  updateTrail(age, direction, span, halfHeight) {
    const positions = this.trail.geometry.attributes.position
    const alphas = this.trail.geometry.attributes.wakeAlpha
    this.localCamera ??= new THREE.Vector3()
    this.side ??= new THREE.Vector3()
    this.view ??= new THREE.Vector3()
    this.localCamera.copy(this.experience.camera.instance.position)
    this.root.worldToLocal(this.localCamera)
    for (let i = 0; i <= SEGMENTS; i++) {
      const lag = i / SEGMENTS * TRAIL_LIFETIME
      const sampleAge = age - lag
      const t = Math.max(sampleAge / FLIGHT_DURATION, 0)
      flightPoint(t, direction, span, this.point, halfHeight)
      flightPoint(t + 0.001, direction, span, this.tangent, halfHeight).sub(this.point).normalize()
      this.point.addScaledVector(this.tangent, -0.07)
      // Face only the ribbon width toward the observer; its centreline stays put.
      const width = 0.017 * (1 - i / SEGMENTS * 0.8)
      this.view.copy(this.localCamera).sub(this.point)
      this.side.crossVectors(this.tangent, this.view)
      if (this.side.lengthSq() < 1e-10) this.side.set(-this.tangent.y, this.tangent.x, 0)
      this.side.normalize().multiplyScalar(width)
      positions.setXYZ(i * 2, this.point.x + this.side.x, this.point.y + this.side.y, this.point.z + this.side.z)
      positions.setXYZ(i * 2 + 1, this.point.x - this.side.x, this.point.y - this.side.y, this.point.z - this.side.z)
      const fade = 1 - THREE.MathUtils.smoothstep(sampleAge, SHIP_LIFETIME - 0.8, SHIP_LIFETIME)
      const alpha = sampleAge < 0 || sampleAge > SHIP_LIFETIME ? 0 : (1 - i / SEGMENTS) ** 1.7 * fade
      alphas.setX(i * 2, alpha)
      alphas.setX(i * 2 + 1, alpha)
    }
    positions.needsUpdate = true
    alphas.needsUpdate = true
  }

  reset() {
    if (this.active) this.ships[this.active.index].visible = false
    this.active = null
    this.elapsed = 0
    this.nextFlight = 2.2
    this.root.visible = false
    this.trail.visible = false
  }

  captureFlightFrame() {
    const { camera, world } = this.experience
    const radius = world.planetCore.bodyRadius
    this.root.quaternion.copy(camera.instance.quaternion)
    this.root.position.set(0, 0, radius + 0.55).applyQuaternion(this.root.quaternion)
    const distance = camera.instance.position.distanceTo(this.root.position)
    const halfHeight = Math.tan(THREE.MathUtils.degToRad(camera.instance.fov * 0.5)) * distance
    const span = Math.max(radius * 1.3, halfHeight * camera.instance.aspect * 1.25 + 0.4)
    return { span, halfHeight }
  }

  update() {
    if (this.destroyed) return
    const { ready, intro, navigation, camera, world, time } = this.experience
    const home = ready && !intro?.active && navigation?.progress === 0 && navigation?.targetProgress === 0
    if (!home || this.motion.matches) { this.reset(); return }
    // Pause clocks in a hidden tab, without accumulating a delayed fleet.
    if (document.hidden) return
    this.elapsed += Math.min(time.delta, 64) / 1000
    if (!this.active && this.elapsed >= this.nextFlight) {
      const index = this.nextShip
      if (this.ships[index]) {
        this.active = { index, start: this.elapsed, frame: this.captureFlightFrame() }
        this.nextShip = (index + 1) % SHIP_STYLES.length
        this.nextFlight = this.elapsed + FLYBY_INTERVAL
      } else if (this.ships[(index + 1) % SHIP_STYLES.length]) {
        this.nextShip = (index + 1) % SHIP_STYLES.length
      }
    }
    if (!this.active) return
    const age = this.elapsed - this.active.start
    if (age > SHIP_LIFETIME + TRAIL_LIFETIME) {
      this.ships[this.active.index].visible = false
      this.active = null
      this.root.visible = false
      return
    }
    this.root.visible = true
    this.active.frame ??= this.captureFlightFrame()
    const { span, halfHeight } = this.active.frame
    const style = SHIP_STYLES[this.active.index]
    const ship = this.ships[this.active.index]
    const t = age / FLIGHT_DURATION
    flightPoint(t, style.direction, span, ship.position, halfHeight)
    flightPoint(t + 0.001, style.direction, span, this.tangent, halfHeight).sub(ship.position).normalize()
    ship.quaternion.setFromUnitVectors(FORWARD, this.tangent)
    this.bank.setFromAxisAngle(BANK_AXIS, 0.78 * style.direction)
    ship.quaternion.multiply(this.bank)
    ship.visible = age <= SHIP_LIFETIME
    const fade = 1 - THREE.MathUtils.smoothstep(age, SHIP_LIFETIME - 0.8, SHIP_LIFETIME)
    ship.userData.paint?.forEach(material => { material.opacity = material.userData.flybyOpacity * fade })
    this.trail.visible = true
    this.updateTrail(age, style.direction, span, halfHeight)
  }

  disposeModel(model) {
    const geometries = new Set(), materials = new Set(), textures = new Set()
    model.traverse(mesh => {
      if (!mesh.isMesh) return
      geometries.add(mesh.geometry)
      for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        materials.add(material)
        Object.values(material).forEach(value => { if (value?.isTexture) textures.add(value) })
      }
    })
    geometries.forEach(geometry => geometry.dispose())
    materials.forEach(material => material.dispose())
    textures.forEach(texture => texture.dispose())
  }

  destroy() {
    this.destroyed = true
    this.disposeModel(this.root)
    this.root.removeFromParent()
    this.ships.length = 0
  }
}
