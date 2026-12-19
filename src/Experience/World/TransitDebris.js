import * as THREE from 'three'
import { journeyPose, PATH_STOPS } from '../JourneyPath.js'

// Each sample is placed once in the route's frame. No emitter follows the
// viewer. Travel, drift and spin all rewind with the same chapter coordinate.
const firstProgress = PATH_STOPS[1]
const legs = [[firstProgress, .5], [.5, .7], [.7, .8], [.8, .896]]
const perLeg = 80
const portraitCount = 46

export default class TransitDebris {
  constructor(experience) {
    this.experience = experience
    const geometry = new THREE.IcosahedronGeometry(1, 0)
    const vertices = geometry.attributes.position
    for (let i = 0; i < vertices.count; i++) {
      const x = vertices.getX(i), y = vertices.getY(i), z = vertices.getZ(i)
      vertices.setXYZ(i, x + .22 * y, y * (.63 + .17 * x), z * .46 + .09 * x)
    }
    geometry.computeVertexNormals()
    this.samples = new THREE.InstancedBufferAttribute(new Float32Array(4 * perLeg), 4)
      .setUsage(THREE.DynamicDrawUsage)
    geometry.setAttribute('trail', this.samples)
    const material = new THREE.ShaderMaterial({
      uniforms: { travel: { value: -2 } },
      transparent: true, depthWrite: false,
      vertexShader: `
        attribute vec4 trail;
        uniform float travel;
        varying vec4 stone;
        void main() {
          float offset = travel - trail.x;
          float fade = 1. - smoothstep(.07, .235, abs(offset));
          if (fade <= 0.) { gl_Position = vec4(2.,2.,2.,1.); stone = vec4(0.); return; }
          float angle = offset * trail.y;
          mat2 roll = mat2(cos(angle), sin(angle), -sin(angle), cos(angle));
          vec3 p = position, n = normal;
          p.xz = roll * p.xz;
          n.xz = roll * n.xz;
          vec3 drift = (viewMatrix * vec4(trail.zw, .1, 0.)).xyz * offset;
          vec3 center = (modelViewMatrix * instanceMatrix[3]).xyz + drift;
          vec4 view = vec4(center + mat3(modelViewMatrix) * mat3(instanceMatrix) * p, 1.);
          gl_Position = projectionMatrix * view;
          vec3 N = normalize(normalMatrix * mat3(instanceMatrix) * n);
          float light = max(0., dot(N, vec3(.52,.78,.34)));
          float edge = pow(1. - abs(clamp(N.z, -1., 1.)), 3.);
          vec3 tint = vec3(.008,.015,.028) + vec3(.2,.29,.43) * light + vec3(.05,.13,.27) * edge;
          float peripheral = smoothstep(.08, .27, length(center.xy) / max(.1,-center.z));
          stone = vec4(tint, fade * peripheral * smoothstep(.85, 2.65, -center.z) * .78);
        }`,
      fragmentShader: `
        varying vec4 stone;
        void main() { gl_FragColor = stone; }`,
    })
    this.mesh = new THREE.InstancedMesh(geometry, material, perLeg)
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    this.mesh.name = 'Transit / mineral fragments'
    this.mesh.visible = false
    this.mesh.frustumCulled = false
    this.eye = new THREE.Vector3()
    this.aim = new THREE.Vector3()
    this.up = new THREE.Vector3()
    this.frame = new THREE.Matrix4()
    this.piece = new THREE.Object3D()
    this.fields = []
    experience.scene.add(this.mesh)
  }

  setRoute(route) {
    this.route = route
    this.aspect = route?.aspect
    this.activeLeg = -1
    this.fields.fill(undefined)
  }

  prepareLeg(leg) {
    if (this.fields[leg]) return
    const { route, eye, aim, up, frame, piece } = this
    const [start, end] = legs[leg]
    const count = route.aspect < .85 ? portraitCount : perLeg
    const matrices = new Float32Array(count * 16)
    const motion = new Float32Array(count * 4)
    let seed = 29731 + leg * 9721
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return seed / 4294967296
    }
    for (let j = 0; j < count; j++) {
      const u = .24 + .52 * random()
      journeyPose(route, THREE.MathUtils.lerp(start, end, u), eye, aim, up)
      frame.lookAt(eye, aim, up)
      const depth = 3.4 + 6 * random()
      const theta = random() * Math.PI * 2
      const radius = depth * (.22 + .23 * random())
      piece.position.set(Math.cos(theta) * radius * Math.min(route.aspect, 2),
        Math.sin(theta) * radius, -depth).applyMatrix4(frame).add(eye)
      piece.rotation.set(random() * 6, random() * 6, random() * 6)
      const grit = j % 6 !== 0
      piece.scale.setScalar(grit ? .009 + random() * .018 : .047 + random() * .099)
      piece.updateMatrix()
      piece.matrix.toArray(matrices, j * 16)
      const offset = j * 4
      motion[offset] = u
      motion[offset + 1] = (random() - .5) * (grit ? 11 : 5)
      motion[offset + 2] = random() - .5
      motion[offset + 3] = random() - .5
    }
    this.fields[leg] = { count, matrices, motion }
  }

  showLeg(index) {
    const { count, matrices, motion } = this.fields[index]
    this.mesh.count = Math.round(count * (this.density ?? 1))
    this.mesh.instanceMatrix.array.set(matrices)
    this.samples.array.set(motion)
    this.mesh.instanceMatrix.needsUpdate = this.samples.needsUpdate = true
    this.activeLeg = index
  }

  update() {
    const nav = this.experience.navigation
    const p = nav.progress
    this.mesh.visible = false
    if (this.route !== nav.route || this.aspect !== nav.route?.aspect) this.setRoute(nav.route)
    if (!nav.route || nav.reducedMotion.matches) return
    // Prepare the first field during the fracture, before any of its rocks
    // can enter the frame. Later legs are each generated at most once.
    if (p > .08 && p <= firstProgress && nav.targetProgress > firstProgress) this.prepareLeg(0)
    if (p <= firstProgress || p >= .896) return
    const i = p < .5 ? 0 : p < .7 ? 1 : p < .8 ? 2 : 3
    const [a, b] = legs[i]
    const u = (p - a) / (b - a)
    if (p !== a) this.prepareLeg(i)
    if (u <= .005 || u >= .995) return
    if (this.activeLeg !== i) this.showLeg(i)
    this.mesh.material.uniforms.travel.value = u
    this.mesh.visible = true
  }

  destroy() {
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
    this.mesh.dispose()
  }
}
