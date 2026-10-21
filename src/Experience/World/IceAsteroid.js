import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

const mix = (a, b, t) => a + (b - a) * t
const fade = t => t * t * (3 - 2 * t)
const hash = (x, y, z) => {
  const v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453
  return v - Math.floor(v)
}
function noise(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z)
  const u = fade(x - ix), v = fade(y - iy), w = fade(z - iz)
  const slice = k => mix(mix(hash(ix, iy, k), hash(ix + 1, iy, k), u), mix(hash(ix, iy + 1, k), hash(ix + 1, iy + 1, k), u), v)
  return mix(slice(iz), slice(iz + 1), w)
}

export function createIceGeometry(mobile = false) {
  const geometry = new THREE.SphereGeometry(1, mobile ? 128 : 224, mobile ? 96 : 160)
  // Intersect a rounded block with large fracture planes. The shallow front
  // is intact; deep missing bites are carved into the perimeter, not added on.
  const planes = [
    [1, -0.12, 0.12, 0.96], [-1, -0.12, 0.08, 0.96],
    [0.12, 1, 0.08, 1.37], [-0.18, -1, 0.12, 1.46],
    [0.24, -0.12, 1, 0.72], [-0.2, 0.25, 1, 0.79], [-0.1, 0.1, -1, 0.68],
    [0.75, 0.67, 0.25, 1.39], [-0.72, 0.72, 0.22, 1.42],
    [0.7, -0.72, 0.3, 1.19], [-0.65, -0.76, 0.25, 1.28],
    [0.75, 0.1, 0.72, 1.02], [-0.75, -0.1, 0.72, 1.02],
    [0.1, 0.8, 0.65, 1.30], [-0.12, -0.8, 0.65, 1.27],
  ]
  const p = geometry.attributes.position, q = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    q.fromBufferAttribute(p, i).normalize()
    let radius = 5
    for (const [x, y, z, d] of planes) {
      const dot = x * q.x + y * q.y + z * q.z
      if (dot > 0) radius = Math.min(radius, d / dot)
    }
    q.multiplyScalar(radius)
    const edge = Math.pow(Math.min(1, Math.abs(q.x) / 0.83), 5)
    const bite = (x, y, width, depth) => depth * Math.exp(-((q.x - x) ** 2 + (q.y - y) ** 2) / width)
    const missing = bite(-0.94, 0.64, 0.035, 0.25) + bite(0.92, 0.51, 0.025, 0.23) + bite(-0.74, -0.93, 0.055, 0.18)
    const broad = (noise(q.x * 3, q.y * 3, q.z * 3) - 0.5) * 0.012
    const chipped = (noise(q.x * 25, q.y * 25, q.z * 25) - 0.5) * (0.005 + edge * 0.025)
    const micro = (noise(q.x * 48, q.y * 48, q.z * 48) - 0.5) * 0.005
    q.multiplyScalar(1 + broad + chipped + micro - missing)
    p.setXYZ(i, q.x, q.y, q.z)
  }
  geometry.computeVertexNormals()
  geometry.computeBoundingSphere()
  return geometry
}

export default class IceAsteroid {
  constructor(experience) {
    this.experience = experience
    this.group = new THREE.Group()
    this.group.name = 'ASTEROID_04_ICE'
    this.group.visible = false
    experience.scene.add(this.group)
    this.rock = new THREE.Group()
    this.group.add(this.rock)
    this.geometry = createIceGeometry(experience.sizes.width < 680)
    const size = 512, pixels = new Uint8Array(size * size * 4)
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const u = x / size * Math.PI * 2, v = y / size * Math.PI
      const nx = Math.cos(u) * Math.sin(v), ny = Math.cos(v), nz = Math.sin(u) * Math.sin(v)
      const n = (f, offset) => noise(nx * f + offset, ny * f, nz * f)
      const value = n(28, 4) * 0.46 + n(65, 8) * 0.30 + n(143, 12) * 0.17 + n(240, 16) * 0.07
      const k = (y * size + x) * 4
      pixels[k] = Math.round(value * 255)
      pixels[k + 1] = Math.round(55 + value * 125)
      pixels[k + 2] = pixels[k]; pixels[k + 3] = 255
    }
    this.bump = new THREE.DataTexture(pixels, size, size, THREE.RGBAFormat)
    this.bump.wrapS = THREE.RepeatWrapping
    this.bump.generateMipmaps = true
    this.bump.minFilter = THREE.LinearMipmapLinearFilter
    this.bump.magFilter = THREE.LinearFilter
    this.bump.needsUpdate = true
    const pmrem = new THREE.PMREMGenerator(experience.renderer.instance)
    const room = new RoomEnvironment()
    this.environment = pmrem.fromScene(room, 0.035)
    room.dispose(); pmrem.dispose()
    this.material = new THREE.MeshPhysicalMaterial({
      color: 0xe3edf1, metalness: 0, roughness: 0.32, roughnessMap: this.bump,
      transmission: 1, thickness: 1.35, ior: 1.31,
      attenuationColor: 0x9eb8c8, attenuationDistance: 4.5,
      bumpMap: this.bump, bumpScale: 0.035,
      envMap: this.environment.texture, envMapIntensity: 0.8,
      clearcoat: 0.12, clearcoatRoughness: 0.17,
      transparent: false, opacity: 1, side: THREE.FrontSide,
    })
    this.mesh = new THREE.Mesh(this.geometry, this.material)
    this.mesh.name = 'Solid_Empty_Fractured_Ice'
    this.rock.add(this.mesh)
    // A local cold mist gives the clear volume something to refract, as in
    // the reference. Opaque queue + explicit alpha blending includes this
    // backdrop in Three's transmission capture without an opaque rectangle.
    this.mist = new THREE.Mesh(new THREE.PlaneGeometry(7.8, 8.2), new THREE.ShaderMaterial({
      uniforms: { uOpacity: { value: 0.76 } },
      vertexShader: 'varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec2 vUv; uniform float uOpacity;
        void main(){vec2 p=(vUv-.5)*2.;float r=length(p);
        float a=exp(-r*r*5.)*(1.-smoothstep(.58,1.,r))*uOpacity;
        float cloud=.91+.07*sin(p.x*7.+sin(p.y*6.))+.02*sin(p.y*17.);
        gl_FragColor=vec4(vec3(.36,.40,.46)*cloud,a);}`,
      depthWrite: false, blending: THREE.CustomBlending,
      blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      blendEquation: THREE.AddEquation,
    }))
    this.mist.name = 'Local_Ice_Mist'
    this.mist.renderOrder = -1
    this.group.add(this.mist)
    this.direction = new THREE.Vector3()
    this.rock.rotation.set(0.06, -0.14, -0.09)
    this.time = 0
  }

  setTarget(target, approach, up) {
    this.group.position.copy(target)
    this.group.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(approach, new THREE.Vector3(), up))
    this.group.visible = true
  }

  update() {
    const e = this.experience
    if (!this.group.visible) return
    this.group.updateWorldMatrix(true, false)
    this.direction.copy(e.camera.instance.position)
    this.group.worldToLocal(this.direction).normalize()
    this.mist.position.copy(this.direction).multiplyScalar(-2.15)
    this.mist.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), this.direction)
    if (!e.ready || e.intro?.active || document.hidden || e.world.planetCore.motionPreference.matches) return
    this.time += Math.min(e.time.delta, 64) / 1000
    this.rock.rotation.y = -0.14 + Math.sin(this.time * 0.19) * 0.24
    this.rock.position.y = Math.sin(this.time * 0.45) * 0.025
  }

  destroy() {
    this.group.removeFromParent()
    this.geometry.dispose(); this.material.dispose(); this.bump.dispose(); this.environment.dispose()
    this.mist.geometry.dispose(); this.mist.material.dispose()
  }
}
