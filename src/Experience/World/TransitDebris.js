import * as THREE from 'three'
import { journeyPose, PATH_STOPS } from '../JourneyPath.js'
import { rockNoiseGLSL } from './RockSurface.js'

// Each sample is placed once in the route's frame. No emitter follows the
// viewer. Travel, drift and spin all rewind with the same chapter coordinate.
const firstProgress = PATH_STOPS[1]
const legs = [[firstProgress, .5], [.5, .7], [.7, .8], [.8, .896]]
const inclinations = [-.34, .62, -.73, .31]
const perLeg = 112
const portraitCount = 64

export default class TransitDebris {
  constructor(experience) {
    this.experience = experience
    const geometry = new THREE.IcosahedronGeometry(1, 2)
    const vertices = geometry.attributes.position
    for (let i = 0; i < vertices.count; i++) {
      const x = vertices.getX(i), y = vertices.getY(i), z = vertices.getZ(i)
      // Sample by coordinate so duplicate vertices on adjacent faces agree.
      const r = .94 + .12 * Math.sin(x * 9 + y * 6 - z * 4)
        + .076 * Math.cos(y * 13 + z * 11) - .085 * Math.abs(x + z)
      vertices.setXYZ(i, r * (x + .22 * y), r * y * (.69 + .17 * x), r * (z * .54 + .09 * x))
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
        varying vec3 grain;
        void main() {
          grain = position + trail.zwx;
          float offset = travel - trail.x;
          float fade = 1. - smoothstep(.065, .225, abs(offset));
          fade *= smoothstep(.015,.16,travel) * (1. - smoothstep(.84,.985,travel));
          if (fade <= 0.) { gl_Position = vec4(2.,2.,2.,1.); stone = vec4(0.); return; }
          float angle = offset * trail.y;
          float range = length(instanceMatrix[0].xyz);
          float slab = smoothstep(.029, .055, range);
          mat2 roll = mat2(cos(angle), sin(angle), -sin(angle), cos(angle));
          // Cleaved slabs and round grains share the same instanced mesh.
          vec3 stretch = vec3(1. + .38 * slab, 1. + .58 * trail.w, 1. + .65 * trail.z);
          vec3 p = position * stretch, n = normal / stretch;
          p.xz = roll * p.xz;
          n.xz = roll * n.xz;
          vec3 drift = (viewMatrix * vec4(trail.zw, .1, 0.)).xyz * offset;
          vec3 center = (modelViewMatrix * instanceMatrix[3]).xyz + drift;
          vec4 view = vec4(center + mat3(modelViewMatrix) * mat3(instanceMatrix) * p, 1.);
          gl_Position = projectionMatrix * view;
          vec3 N = normalize(normalMatrix * mat3(instanceMatrix) * n);
          float light = max(0., dot(N, vec3(.52,.78,.34)));
          float edge = pow(1. - abs(clamp(N.z, -1., 1.)), 3.);
          vec3 tint = vec3(.004,.009,.017) + vec3(.14,.20,.29) * light + vec3(.04,.10,.19) * edge;
          // Keep a clear center even on tall displays and during an orbit.
          vec2 ndc = center.xy * vec2(projectionMatrix[0][0], projectionMatrix[1][1]) / max(.1,-center.z);
          float peripheral = smoothstep(.29, .67, length(ndc));
          float depth = smoothstep(1.1, 2.65, -center.z) * (1. - smoothstep(10., 18., -center.z));
          float glint = pow(max(0., dot(N, vec3(-.75,.4,.52))), 8.);
          float distanceFade = smoothstep(4., 13., -center.z);
          tint = mix(tint, tint * vec3(.52,.68,.82) + vec3(.009,.021,.044), distanceFade);
          float edgeMask = 1. - smoothstep(1.,1.18,max(abs(ndc.x),abs(ndc.y)));
          stone = vec4(tint + vec3(.11,.17,.26) * glint, fade * peripheral * depth * edgeMask * .89);
        }`,
      fragmentShader: `
        ${rockNoiseGLSL}
        varying vec4 stone;
        varying vec3 grain;
        void main() {
          float footprint = length(fwidth(grain));
          float beds = rockNoise(grain * vec3(3., 7., 4.));
          float grit = rockNoise(grain * 14.);
          float relief = mix(.53, .19 + .68 * beds + .42 * grit, 1. - smoothstep(.07,.32,footprint));
          gl_FragColor = vec4(stone.rgb * relief * relief, stone.a);
        }`,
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
      const near = j % 5 === 1
      const far = j % 5 === 2
      const depth = near ? 2.1 + random() * 1.6 : far ? 8 + random() * 6 : 3.8 + 4 * random()
      // Alternating inclined streams guide the eye through each bend.
      const axis = inclinations[leg] + (u - .5) * (leg % 2 ? 1.3 : -1.3)
      const theta = j % 3 === 0 ? random() * Math.PI * 2
        : axis + (j % 2) * Math.PI + (random() - .5) * (near ? .94 : .62)
      const radius = depth * ((near ? .30 : .19) + .19 * random())
      piece.position.set(Math.cos(theta) * radius * Math.min(route.aspect, 2),
        Math.sin(theta) * radius, -depth).applyMatrix4(frame).add(eye)
      piece.rotation.set(random() * 6, random() * 6, random() * 6)
      const grit = near || j % 6 !== 0
      piece.scale.setScalar(near ? .006 + random() * .012
        : grit ? .01 + random() * .019 : .045 + random() * .087)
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
    // Start preparing the next buffer while the current field fades out.
    if (u > .88 && i + 1 < legs.length && nav.targetProgress > b) this.prepareLeg(i + 1)
    if (u < .12 && i > 0 && nav.targetProgress < a) this.prepareLeg(i - 1)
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
