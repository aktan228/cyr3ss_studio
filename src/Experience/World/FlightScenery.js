import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { applyIntroSurface, applyBeltShadow, atmosphereMaterial } from './IntroSurface.js'
import { flightPose, flightWidth, flightScale } from './FlightPath.js'

// Name, source model, landscape X, portrait X, height, depth, radius.
export const INTRO_PLANET_PLACEMENTS = [
  ['Tatooine',         5, -17, -1.8,   9, 330, 10.5],
  ['Commerce',         7,  20,  4.6, -12, 245, 10],
  ['Mercury',          6, -18, -4.3,  11, 145,  9],
  ['Ice Planet Blink', 8,  17,  4.7,  -9,  90,  8],
]
export const RINGED_PLANET_PLACEMENT = { desktopX: -11.5, mobileX: -2.1, y: 16, z: 50 }

// Time of closest approach, offset from the flight lane and radius.
// A handful of near silhouettes establish speed without covering the subject.
const flybys = [
  [.76,  11.5, -4.8, 1.55],
  [1.65, -13,  -5.8, 1.75],
  [2.61,  12,   5.2, 1.35],
  [3.48,  15,   2.7, 1.6],
  [4.10, -14,  -4.5, 1.25],
  [4.95,  18,   5.2, 1.8],
  [6.10,  13,  -3.3, 1.1],
]
const { lerp } = THREE.MathUtils

export default class FlightScenery {
  constructor(experience, enabled = true) {
    this.experience = experience
    this.root = new THREE.Group()
    this.root.name = 'Intro flight / world anchored scenery'
    this.root.quaternion.copy(experience.camera.homeQuaternion)
    this.root.visible = false
    this.resources = new Set()
    this.destroyed = false
    this.planets = []
    this.light = experience.world.environment.introLight
    if (!enabled) return
    experience.scene.add(this.root)
    this.sunDirection = new THREE.Vector3(1, .36, .23).normalize().applyQuaternion(this.root.quaternion)
    this.beltCenter = new THREE.Vector3()
    this.beltRadius = { value: 1 }
    this.dummy = new THREE.Object3D()
    this.createStars(experience.sizes.width < 768 ? 480 : 900)
    this.light.position.copy(this.sunDirection).multiplyScalar(60)
    if (experience.loadingManager) this.loadAssets(experience)
  }

  own(resource) {
    this.resources.add(resource)
    return resource
  }

  trackMesh(mesh) {
    this.own(mesh.geometry)
    for (const material of [mesh.material].flat()) {
      this.own(material)
      for (const value of Object.values(material)) if (value?.isTexture) this.own(value)
    }
  }

  loadAssets(experience) {
    const manager = experience.loadingManager
    const token = '/models/intro/install'
    manager.itemStart(token)
    const loader = new GLTFLoader(manager)
    const names = ['asteroid-1a', 'asteroid-1e', 'asteroid-2a', 'belt-planet', 'belt-rock',
      'tatooine', 'planet_mercury', 'planet_commerce', 'ice_planet_blink']
    const models = names.map(name => experience.world?.asteroidFlybys?.sources?.get(name)
      ?? loader.loadAsync(`/models/intro/${name}.glb`).then(gltf => {
      gltf.scene.traverse(node => { if (node.isMesh) this.trackMesh(node) })
      if (this.destroyed) this.disposeResources()
      return gltf.scene
    }))
    const manifest = new THREE.FileLoader(manager).setResponseType('json').loadAsync('/models/intro/manifest.json')
    this.assetsReady = Promise.all([...models, manifest]).then(results => {
      if (this.destroyed) return
      for (const [name, index] of INTRO_PLANET_PLACEMENTS) {
        const planet = results[index]
        planet.name = name
        planet.traverse(node => {
          if (node.isMesh) applyIntroSurface(node.material, { planet: true, sunDirection: this.sunDirection })
        })
        this.planets.push(planet)
        this.root.add(planet)
      }
      const meshes = results.slice(0, 5).map(scene => scene.getObjectByProperty('isMesh', true))
      this.installAssets(meshes, results.at(-1), experience.sizes.width < 768)
    }).catch(error => {
      if (this.destroyed) return
      this.destroy()
      manager.itemError(token)
      console.error('Unable to load intro models', error)
    }).finally(() => manager.itemEnd(token))
  }

  installAssets(meshes, manifest, mobile) {
    meshes.forEach((mesh, i) => {
      if (this.experience.world?.asteroidFlybys?.resources?.has(mesh.geometry)) {
        mesh = meshes[i] = new THREE.Mesh(mesh.geometry, this.own(mesh.material.clone()))
      } else this.trackMesh(mesh)
      applyIntroSurface(mesh.material, { planet: i === 3, sunDirection: this.sunDirection })
    })
    this.rockCount = mobile ? 32 : 60
    this.rocks = meshes.slice(0, 3).map((mesh, i) => {
      const count = Math.floor((this.rockCount + 2 - i) / 3)
      const field = this.own(new THREE.InstancedMesh(mesh.geometry, mesh.material, count))
      field.name = `Intro downloaded asteroid ${['1a', '1e', '2a'][i]}`
      this.root.add(field)
      return field
    })
    this.createBeltPlanet(meshes[3], meshes[4], manifest.belt, mobile)
    this.layout(this.aspect())
  }

  aspect() {
    return this.experience.camera.instance?.aspect ?? (this.experience.sizes.width < 768 ? 390 / 844 : 1.6)
  }

  layout(aspect) {
    this.lastAspect = aspect
    const width = flightWidth(aspect)
    const scale = flightScale(width)
    this.planets.forEach((planet, i) => {
      const [, , desktopX, mobileX, y, z, radius] = INTRO_PLANET_PLACEMENTS[i]
      planet.position.set(lerp(mobileX, desktopX, width), y, z)
      planet.scale.setScalar(radius * scale)
    })
    const { desktopX, mobileX, y, z } = RINGED_PLANET_PLACEMENT
    // The outermost, tilted orbit needs more horizontal room than the disks.
    const beltWidth = THREE.MathUtils.smootherstep(aspect, .43, 1.63)
    const narrow = Math.min(1, aspect / .48)
    this.beltPlanet.position.set(lerp(mobileX, desktopX, beltWidth) * narrow, y, z)
    this.beltRadius.value = lerp(1.6, 3.85, beltWidth) * narrow
    this.beltPlanet.scale.setScalar(this.beltRadius.value)
    this.beltPlanet.getWorldPosition(this.beltCenter)

    // Scatter in the lane's local frame once per layout. The rocks stay
    // fixed in world space as the viewer passes through the gaps.
    const dummy = this.dummy
    const pose = {}
    for (let i = 0; i < this.rockCount; i++) {
      const near = flybys[i]
      const t = near ? near[0] : .3 + 5.4 * (i - flybys.length) / (this.rockCount - flybys.length)
      flightPose(t, 7, dummy.position, dummy.rotation, aspect < 1, aspect, pose)
      // Rotate the whole distribution clear of the four planetary limbs.
      const angle = i * 2.399963 - .82
      const span = 37 + Math.sin(i * 19.7) * 14
      dummy.position.x += (near ? near[1] : Math.cos(angle) * span) * lerp(.32, 1, width)
      dummy.position.y += near ? near[2] : Math.sin(angle) * span * .72
      dummy.rotation.set(i * 1.3, i * .7, i * 2.1)
      dummy.scale.setScalar((near ? near[3] : .85 + Math.sin(i * 7.3) * .58) * scale)
      dummy.updateMatrix()
      this.rocks[i % 3].setMatrixAt(Math.floor(i / 3), dummy.matrix)
    }
    for (const field of this.rocks) {
      field.instanceMatrix.needsUpdate = true
      field.computeBoundingSphere()
    }
  }

  createBeltPlanet(planetMesh, rockMesh, matrices, mobile) {
    this.beltPlanet = new THREE.Group()
    this.beltPlanet.name = 'spacehead / planet_with_asteroid_belt / CC BY 3.0'
    this.beltPlanet.rotation.set(.145, 0, .43)
    this.planetSurface = new THREE.Mesh(planetMesh.geometry, planetMesh.material)
    this.beltPlanet.add(this.planetSurface)
    const count = Math.min(matrices.length, mobile ? 100 : 200)
    applyBeltShadow(rockMesh.material, this.sunDirection, this.beltCenter, this.beltRadius)
    const belt = this.own(new THREE.InstancedMesh(rockMesh.geometry, rockMesh.material, count))
    belt.name = 'Original particle belt / instanced'
    // Preserve the authored transforms. Frame a larger core inside the ring.
    belt.scale.setScalar(.7)
    for (let i = 0; i < count; i++) {
      this.dummy.matrix.fromArray(matrices[Math.floor(i * matrices.length / count)])
      belt.setMatrixAt(i, this.dummy.matrix)
    }
    belt.instanceMatrix.needsUpdate = true
    belt.computeBoundingSphere()
    this.beltPlanet.add(belt)
    const atmosphere = new THREE.Mesh(planetMesh.geometry, this.own(atmosphereMaterial(this.sunDirection)))
    atmosphere.scale.setScalar(1.035)
    atmosphere.name = 'Cold atmospheric limb'
    this.beltPlanet.add(atmosphere)
    this.root.add(this.beltPlanet)
    this.belt = belt
  }

  createStars(count) {
    const vertices = new Float32Array(count * 3)
    let seed = 0x73c3a91
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return seed / 0x100000000
    }
    for (let i = 0; i < count; i++) {
      const angle = random() * Math.PI * 2, radius = Math.sqrt(random()) * 65
      vertices.set([Math.cos(angle) * radius, Math.sin(angle) * radius, random() * 366], i * 3)
    }
    const geometry = this.own(new THREE.BufferGeometry())
    geometry.setAttribute('position', new THREE.BufferAttribute(vertices, 3))
    // Very short, perspective-aligned glints. Only the near field has
    // exposure stretch. The distant starfield is unchanged.
    this.starMaterial = this.own(new THREE.ShaderMaterial({
      uniforms: { uFade: { value: 1 }, uRush: { value: 0 }, uDpr: { value: 1 } },
      vertexShader: `
        uniform float uRush, uDpr;
        varying vec2 vAxis;
        varying float vStretch, vAlpha;
        void main() {
          vec4 v = modelViewMatrix * vec4(position, 1.);
          vec3 axis = modelViewMatrix[2].xyz;
          float depth = max(1., -v.z);
          vec2 drift = axis.xy + v.xy * axis.z / depth;
          vAxis = normalize(drift * vec2(1., -1.) + vec2(.00001));
          float nearField = 1. - smoothstep(8., 86., depth);
          vStretch = 1. + min(2.2, length(drift) * (1. + 2.5 * uRush) * nearField);
          vAlpha = smoothstep(3., 13., depth) * (1. - smoothstep(74., 148., depth));
          gl_PointSize = (1.7 + 1.9 * nearField) * vStretch * uDpr;
          gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: `
        uniform float uFade;
        varying vec2 vAxis;
        varying float vStretch, vAlpha;
        void main() {
          vec2 p = gl_PointCoord * 2. - 1.;
          vec2 q = vec2(dot(p, vAxis), dot(p, vec2(-vAxis.y, vAxis.x)) * vStretch);
          gl_FragColor = vec4(.55, .74, 1., exp(-4.6 * dot(q, q)) * vAlpha * uFade * .54);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    }))
    const stars = new THREE.Points(geometry, this.starMaterial)
    stars.frustumCulled = false
    this.root.add(stars)
  }

  update(time, rush, fade) {
    if (this.destroyed || !this.starMaterial) return
    this.light.intensity = 1.2 * fade
    const uniforms = this.starMaterial.uniforms
    uniforms.uFade.value = fade
    uniforms.uRush.value = rush
    uniforms.uDpr.value = this.experience.sizes.pixelRatio || 1
    if (!this.beltPlanet) return
    const aspect = this.aspect()
    if (this.lastAspect !== aspect) this.layout(aspect)
    for (let i = 0; i < this.planets.length; i++) this.planets[i].rotation.y = time * (.025 + i * .01)
    this.belt.rotation.y = time * .012
    this.planetSurface.rotation.y = time * .035
  }

  destroy() {
    if (this.destroyed) return
    this.destroyed = true
    this.light.intensity = 0
    this.root.removeFromParent()
    this.root.clear()
    this.assetsReady = null
    this.disposeResources()
    this.planets.length = 0
    this.beltPlanet = this.planetSurface = this.belt = this.rocks = this.starMaterial = null
  }

  disposeResources() {
    this.resources.forEach(resource => resource.dispose())
    this.resources.clear()
  }
}


