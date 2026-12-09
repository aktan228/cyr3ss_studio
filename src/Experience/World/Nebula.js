import * as THREE from 'three'
import Experience from '../Experience.js'
import { setHomeCornerPosition } from './GalaxyPlacement.js'
import { GALAXY_NOISE_SIZE, surfaceVertex, photoFragment, dustFragment, mistFragment, coreFragment, starVertex, starFragment } from './GalaxyShaders.js'

const WIDTH = 110
const INCLINATION = 0.62
const HEIGHT = WIDTH * 0.672 / Math.cos(INCLINATION)
const PIVOT = new THREE.Vector2(0.501, 0.511)

function createNoiseTexture() {
  const size = GALAXY_NOISE_SIZE
  const values = new Uint8Array(size * size)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const value = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
      values[y * size + x] = Math.round((value - Math.floor(value)) * 255)
    }
  }
  const texture = new THREE.DataTexture(values, size, size, THREE.RedFormat)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.minFilter = texture.magFilter = THREE.LinearFilter
  texture.needsUpdate = true
  return texture
}

// A hybrid M81: a photographic relief, separated dust strata and a genuine 3D stellar disk.
export default class Nebula {
  constructor() {
    this.experience = new Experience()
    this.motionPreference = matchMedia('(prefers-reduced-motion: reduce)')
    this.rotationSpeed = 0.0075 // About 0.43 degrees/second; the inclined disk turns in 3D.
    this.disposed = false
    this.materials = []
    this.geometries = new Set()
    this.uniforms = {
      uReveal: { value: 0 },
      uTime: { value: 0 },
      uMotion: { value: 0 },
      uPixelRatio: { value: this.experience.sizes.pixelRatio },
      uPhoto: { value: null },
      uNoise: { value: createNoiseTexture() },
    }
    this.group = new THREE.Group()
    // M81 now occupies the previous small galaxy's HOME corner.
    this.group.rotation.set(INCLINATION, 0, 0.28)
    this.diskOrientation = this.group.quaternion.clone()
    this.homeOrientation = this.experience.camera.homeQuaternion.clone().multiply(this.diskOrientation)
    this.contactPosition = new THREE.Vector3()
    this.contactOrientation = new THREE.Quaternion()
    this.contactBlend = 0
    this.contactTarget = 0
    this.contactFrom = 0
    this.contactElapsed = 0
    this.disk = new THREE.Group()
    this.group.add(this.disk)
    this.experience.scene.add(this.group)
    this.texture = new THREE.TextureLoader(this.experience.loadingManager).load(
      '/textures/space/m81-hubble-depth-v2.webp',
      texture => {
        if (this.disposed) { texture.dispose(); return }
        texture.colorSpace = THREE.SRGBColorSpace
        this.uniforms.uPhoto.value = texture
        this.buildSurfaces()
        this.buildStars(texture.image)
        this.update()
      },
    )
    this.texture.colorSpace = THREE.SRGBColorSpace
    this.update()
  }

  makeMaterial(fragmentShader, extra = {}, additive = false) {
    const material = new THREE.ShaderMaterial({
      uniforms: { ...this.uniforms, ...extra },
      vertexShader: surfaceVertex,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      side: THREE.DoubleSide,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    })
    this.materials.push(material)
    return material
  }

  buildSurfaces() {
    const geometry = new THREE.PlaneGeometry(WIDTH, HEIGHT, 64, 40)
    const positions = geometry.attributes.position
    const uv = geometry.attributes.uv
    for (let i = 0; i < positions.count; i++) {
      const u = uv.getX(i) - PIVOT.x
      const v = uv.getY(i) - PIVOT.y
      const radius = Math.hypot(u, v)
      const angle = Math.atan2(v, u)
      const relief = Math.sin(angle * 2.0 - radius * 17.0) * Math.sin(radius * 24.0) * 1.2
      positions.setXYZ(i, u * WIDTH, v * HEIGHT, relief - 5)
    }
    geometry.computeBoundingSphere()
    this.geometries.add(geometry)
    this.photo = new THREE.Mesh(geometry, this.makeMaterial(photoFragment))
    this.photo.renderOrder = -90
    this.disk.add(this.photo)

    this.dustLayers = []
    for (let i = 0; i < 3; i++) {
      const absorption = i === 2
      const layer = new THREE.Mesh(geometry, this.makeMaterial(dustFragment, {
        uLayer: { value: i },
        uAbsorption: { value: absorption ? 1 : 0 },
      }, !absorption))
      layer.position.z = 2 + i * 3
      layer.scale.setScalar(1 + i * 0.012)
      layer.renderOrder = absorption ? -78 : -88 + i
      this.dustLayers.push(layer)
      this.disk.add(layer)
    }
    // Extended blue-white mist belongs to M81, at several depths around its disk.
    // It shares the disk transform, intro reveal and paused animation clock.
    this.mistLayers = []
    for (let i = 0; i < 3; i++) {
      const extent = 1.45 + i * 0.32
      const mist = new THREE.Mesh(geometry, this.makeMaterial(mistFragment, {
        uLayer: { value: i }, uExtent: { value: extent },
      }, true))
      mist.scale.setScalar(extent)
      mist.position.z = -9 + i * 9
      mist.renderOrder = -89 + i * 5
      this.disk.add(mist)
      this.mistLayers.push(mist)
    }
    const glowGeometry = new THREE.PlaneGeometry(23, 23)
    this.geometries.add(glowGeometry)
    this.core = new THREE.Mesh(glowGeometry, this.makeMaterial(coreFragment, {}, true))
    this.core.position.z = 5
    this.core.renderOrder = -83
    this.disk.add(this.core)
  }

  buildStars(image) {
    const canvas = document.createElement('canvas')
    canvas.width = 1024
    canvas.height = Math.round(1024 * image.height / image.width)
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) return
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data
    let seed = 8102026
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return seed / 4294967296
    }
    const gaussian = () => Math.sqrt(-2 * Math.log(Math.max(0.00001, random()))) * Math.cos(random() * Math.PI * 2)
    const positions = []
    const colors = []
    const sizes = []
    const brightness = []
    const cool = new THREE.Color('#b3d8ff')
    const warm = new THREE.Color('#ffe2b4')
    const white = new THREE.Color('#f5f4ed')
    const addStar = (x, y, z, color, size, light) => {
      positions.push(x, y, z)
      color.toArray(colors, colors.length)
      sizes.push(size)
      brightness.push(light)
    }
    // A small, warm stellar bulge, with an actual thickness around the nucleus.
    for (let i = 0; i < 1600; i++) {
      addStar(gaussian() * 4.2, gaussian() * 3.8, gaussian() * 3.2,
        random() > 0.35 ? warm : white, 0.65 + random() * 1.5, 0.15 + random() * 0.35)
    }
    // Sample the M81 image to place stars along its observed luminous arms.
    let accepted = 0
    for (let attempt = 0; accepted < 12000 && attempt < 300000; attempt++) {
      const u = random()
      const v = random()
      const radius = Math.hypot((u - PIVOT.x), (v - PIVOT.y) * 1.32)
      if (radius > 0.55 || radius < 0.07) continue
      const px = Math.min(canvas.width - 1, Math.floor(u * canvas.width))
      const py = Math.min(canvas.height - 1, Math.floor((1 - v) * canvas.height))
      const index = (py * canvas.width + px) * 4
      const r = pixels[index] / 255
      const g = pixels[index + 1] / 255
      const b = pixels[index + 2] / 255
      const light = r * 0.2126 + g * 0.7152 + b * 0.0722
      if (light < 0.045 || random() > Math.min(0.85, light * 1.5)) continue
      const color = random() < 0.58 ? white : b > r * 0.88 ? cool : warm
      const prominent = random() < 0.008
      addStar((u - PIVOT.x) * WIDTH, (v - PIVOT.y) * HEIGHT,
        gaussian() * (1.3 + radius * 3.0) + 1.5,
        color, prominent ? 4.5 + random() * 3 : 0.8 + Math.pow(random(), 2) * 2.3,
        prominent ? 1.1 : 0.25 + random() * 0.5)
      accepted++
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    geometry.setAttribute('aSize', new THREE.Float32BufferAttribute(sizes, 1))
    geometry.setAttribute('aBrightness', new THREE.Float32BufferAttribute(brightness, 1))
    geometry.computeBoundingSphere()
    this.geometries.add(geometry)
    this.starCount = sizes.length
    const material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: starVertex,
      fragmentShader: starFragment,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthTest: true,
      depthWrite: false,
    })
    this.materials.push(material)
    this.stars = new THREE.Points(geometry, material)
    this.stars.renderOrder = -80
    this.disk.add(this.stars)
    canvas.width = canvas.height = 1
  }

  setReveal(value) {
    this.uniforms.uReveal.value = value
    this.group.visible = value > 0
  }

  update() {
    const { width, height, pixelRatio } = this.experience.sizes
    const narrow = width / height < 1
    const panel = this.experience.contactPanel
    const target = panel?.isOpen && !panel.closeAnimation ? 1 : 0
    if (target !== this.contactTarget) {
      this.contactFrom = this.contactBlend
      this.contactTarget = target
      this.contactElapsed = 0
    }
    if (this.motionPreference.matches) this.contactBlend = target
    else if (!document.hidden && this.contactBlend !== target) {
      // Finish before the 1.1s drawer exit; rapid reopen starts at the current pose.
      this.contactElapsed = Math.min(850, this.contactElapsed + Math.min(this.experience.time.delta, 100))
      const progress = THREE.MathUtils.smootherstep(this.contactElapsed, 0, 850)
      this.contactBlend = THREE.MathUtils.lerp(this.contactFrom, target, progress)
    }
    // Fixed world position gives camera translation genuine parallax between strata.
    setHomeCornerPosition(this.group.position, width, height, this.experience.camera.homeQuaternion)
    this.group.quaternion.copy(this.homeOrientation)
    const homeScale = narrow ? 0.85 : 1
    this.group.scale.setScalar(homeScale)
    if (this.contactBlend > 0) {
      // Frame the existing 3D galaxy through the contact glass at every route stop.
      const camera = this.experience.camera.instance
      const distance = 135
      const halfHeight = Math.tan(THREE.MathUtils.degToRad(camera.getEffectiveFOV()) / 2) * distance
      const halfWidth = halfHeight * camera.aspect
      this.contactPosition.set(halfWidth * .72, halfHeight * .72, -distance)
        .applyQuaternion(camera.quaternion).add(camera.position)
      this.contactOrientation.copy(camera.quaternion).multiply(this.diskOrientation)
      this.group.position.lerp(this.contactPosition, this.contactBlend)
      this.group.quaternion.slerp(this.contactOrientation, this.contactBlend)
      this.group.scale.setScalar(THREE.MathUtils.lerp(homeScale, Math.min(1, halfWidth * 1.2 / WIDTH), this.contactBlend))
    }
    this.uniforms.uPixelRatio.value = pixelRatio
    if (this.stars) this.stars.geometry.setDrawRange(0, Math.min(this.starCount, width < 768 ? 7600 : this.starCount))
    const animate = !this.motionPreference.matches && !document.hidden
    this.uniforms.uMotion.value = animate ? 1 : 0
    if (!animate || this.uniforms.uReveal.value === 0) return
    const dt = Math.min(this.experience.time.delta, 100) / 1000
    this.uniforms.uTime.value += dt
    this.disk.rotation.z = (this.disk.rotation.z + this.rotationSpeed * dt) % (Math.PI * 2)
  }

  dispose() {
    this.disposed = true
    this.group.removeFromParent()
    this.geometries.forEach(geometry => geometry.dispose())
    this.materials.forEach(material => material.dispose())
    this.texture.dispose()
    this.uniforms.uNoise.value.dispose()
  }
}
