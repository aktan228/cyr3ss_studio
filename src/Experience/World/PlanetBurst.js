import * as THREE from 'three'
import { WAVE_ANGLE, WAVE_HEIGHT } from './PlanetFissure.js'

const smooth = THREE.MathUtils.smootherstep
const wavePlaneSize = 7
export const BURST_IMPACT_PHASE = 0.46

export function burstPose(progress) {
  return {
    flash: smooth(progress, 0.30, 0.433) * (1 - smooth(progress, 0.453, 0.60)),
    fragmentGlow: smooth(progress, 0.15, 0.41) * (1 - smooth(progress, 0.46, 0.75)),
    shock: smooth(progress, 0.412, 0.485) * (1 - smooth(progress, 0.58, 0.79)),
    expansion: THREE.MathUtils.smoothstep(progress, 0.41, 0.77),
    debris: THREE.MathUtils.clamp((progress - 0.32) / 0.55, 0, 1),
  }
}

const burstPlaneVertex = `
  varying vec2 vField;
  void main() {
    vField = uv * 2.0 - 1.0;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const flashFragment = `
  uniform float uFlash, uImpact;
  varying vec2 vField;
  void main() {
    float across = dot(vField, vec2(.339, .941));
    float radial = exp(-dot(vField, vField) * 10.);
    float stripe = abs(across) / max(.013, fwidth(across));
    float glint = exp(-stripe - abs(vField.x) * 5.);
    vec3 light = vec3(.23, .62, 1.) * (.135 * radial + .185 * glint) * (uFlash + .08 * uImpact);
    gl_FragColor = vec4(light, 1.0);
  }
`

const pressureFragment = `
  uniform float uShock, uExpansion;
  varying vec2 vField;
  void main() {
    float detail = 1. - smoothstep(.015, .055, fwidth(vField.x) * 2.);
    float stream = vField.y + sin(vField.x * 49.0) * 0.013 + detail * sin(vField.x * 173.0) * 0.004;
    float span = abs(vField.x) / mix(0.31, 0.79, uExpansion);
    float along = exp(-span * span * 2.2) * (1.0 - smoothstep(0.58, 1.0, abs(vField.x)));
    float width = mix(0.27, 0.56, uExpansion);

    // The crest splits into two broken lobes moving out along the fault.
    float lobe = abs(vField.x) - mix(.055, .72, uExpansion);
    float crest = 1. - smoothstep(.0, .14, abs(lobe));
    float split = stream + (.015 + .054 * uExpansion) * sin(23. * vField.x + 3. * uExpansion);
    float front = exp(-abs(stream) * 19.0) * (.76 + .46 * crest);
    front += exp(-abs(split) * 35.) * crest * .78;
    float wake = exp(-abs(stream) / width) * (1.0 - smoothstep(0.46, 0.85, abs(stream)));
    vec3 light = vec3(0.50, 0.77, 1.0) * front * 0.62;
    light += vec3(0.065, 0.27, 0.84) * wake * 0.49;
    gl_FragColor = vec4(light * along * uShock * .12, 1.0);
  }
`

const debrisVertex = `
  uniform float uProgress, uRadius, uPixelRatio;
  attribute vec4 aDebris;
  varying float vLight, vDust, vSeed;
  void main() {
    float lifetime = aDebris.z;
    float age = clamp((uProgress - aDebris.y) / lifetime, 0.0, 1.0);
    float travel = age * (1.47 - age * .47) * (1. - .24 * age * aDebris.w);
    vec3 center = (position * (0.52 + travel * aDebris.x) + vec3(0.0, ${WAVE_HEIGHT}, 0.0)) * uRadius;
    float curl = sin(3.14159265 * age) * age * (.11 + .26 * aDebris.w);
    center.xy += vec2(-position.y, position.x) * curl * uRadius * sin(aDebris.x * 4.);
    center.z = min(center.z, uRadius * 1.34);
    vec4 view = modelViewMatrix * vec4(center, 1.0);
    vDust = aDebris.w;
    vSeed = aDebris.x;
    vLight = smoothstep(0.0, 0.09, age) * (1.0 - smoothstep(0.33, 1.0, age));
    float diameter = mix(2.0 + vSeed * 1.1, 22.0 + 31.0 * age, vDust) * uRadius / max(2.0, -view.z);
    gl_PointSize = clamp(diameter, 1.1, mix(4.5, 21.0, vDust)) * uPixelRatio;
    gl_Position = projectionMatrix * view;
  }
`

const debrisFragment = `
  varying float vLight, vDust, vSeed;
  void main() {
    vec2 p = gl_PointCoord * 2.0 - 1.0;
    float r = length(p);
    float a = atan(p.y, p.x + .00001) + vSeed;
    float edge = 0.68 + 0.12 * sin(a * 3.0 + vSeed) + 0.07 * cos(a * 5.0);
    float chip = (1.0 - smoothstep(edge - 0.17, edge, r)) * (0.68 + 0.25 * p.y);
    float dust = exp(-r * r * 3.8) * (1.0 - smoothstep(0.66, 1.0, r)) * 0.039;
    vec3 color = mix(vec3(0.31, 0.58, 0.94), vec3(0.25, 0.48, 0.84), vDust);
    float swirl = .79 + .21 * sin(4. * a + 9. * r + vSeed);
    gl_FragColor = vec4(color, mix(chip, dust * swirl, vDust) * vLight);
  }
`

export default class PlanetBurst {
  constructor(radius, mobile, homeQuaternion = new THREE.Quaternion()) {
    this.radius = radius
    this.group = new THREE.Group()
    this.group.name = 'C3 core, shockwave and ejecta'
    this.group.visible = false
    this.group.quaternion.copy(homeQuaternion)
    this.wave = new THREE.Mesh(new THREE.PlaneGeometry(radius * wavePlaneSize, radius * wavePlaneSize), new THREE.ShaderMaterial({
      uniforms: { uFlash: { value: 0 }, uImpact: { value: 0 } },
      vertexShader: burstPlaneVertex, fragmentShader: flashFragment,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }))
    this.pressure = new THREE.Mesh(this.wave.geometry, new THREE.ShaderMaterial({
      uniforms: { uShock: { value: 0 }, uExpansion: { value: 0 } },
      vertexShader: burstPlaneVertex, fragmentShader: pressureFragment,
      transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.AdditiveBlending,
    }))
    // A nearly edge-on plane passes through the planet with both near and far ejecta.
    this.pressure.rotation.set(1.29, 0, WAVE_ANGLE, 'ZYX')
    this.pressure.position.y = radius * WAVE_HEIGHT
    this.group.add(this.pressure)
    this.wave.position.z = -radius * 0.32
    this.billboard = new THREE.Group()
    this.billboard.add(this.wave)
    this.group.add(this.billboard)

    // Tight forward scatter shares the optical axis of the softer flash.
    // The disc is fully feathered, leaving the plate silhouettes intact.
    this.core = new THREE.Mesh(new THREE.PlaneGeometry(radius * 3.6, radius * 3.6), new THREE.ShaderMaterial({
      uniforms: { uHeat: { value: 0 } },
      vertexShader: burstPlaneVertex,
      fragmentShader: `
        uniform float uHeat;
        varying vec2 vField;
        void main() {
          float r = dot(vField, vField) + .84 * pow(abs(vField.y + .36 * vField.x), 2.);
          vec3 light = vec3(.22, .54, 1.) * .78 * exp(-r * 13.)
            + vec3(.54, .86, 1.) * .64 * exp(-r * 56.);
          gl_FragColor = vec4(light, uHeat);
        }
      `,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }))
    this.billboard.add(this.core)

    const count = mobile ? 280 : 540
    const directions = new Float32Array(count * 3)
    const properties = new Float32Array(count * 4)
    let seed = 293652
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return seed / 4294967296
    }
    for (let i = 0; i < count; i++) {
      const depth = (random() * 2 - 1) * 0.57
      const angle = WAVE_ANGLE + (i % 2) * Math.PI + (random() - 0.5) * (i % 5 < 2 ? 0.35 : 0.83)
      const span = Math.sqrt(1 - depth * depth)
      const dust = i % 5 > 1
      directions.set([Math.cos(angle) * span, Math.sin(angle) * span, depth], i * 3)
      properties.set([2.4 + random() * (dust ? 5.4 : 7.5), random() * 0.20, 0.46 + random() * 0.34, Number(dust)], i * 4)
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(directions, 3))
    geometry.setAttribute('aDebris', new THREE.BufferAttribute(properties, 4))
    geometry.setDrawRange(0, Math.round(count * 2 / 3))
    this.points = new THREE.Points(geometry, new THREE.ShaderMaterial({
      uniforms: { uProgress: { value: 0 }, uRadius: { value: radius }, uPixelRatio: { value: 1 } },
      vertexShader: debrisVertex, fragmentShader: debrisFragment,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }))
    this.points.frustumCulled = false
    this.points.renderOrder = 1
    this.group.add(this.points)

    const rockGeometry = new THREE.IcosahedronGeometry(1, 0)
    const rockVertices = rockGeometry.attributes.position
    for (let i = 0; i < rockVertices.count; i++) {
      const x = rockVertices.getX(i), y = rockVertices.getY(i), z = rockVertices.getZ(i)
      const irregularity = 0.83 + 0.24 * Math.sin(x * 9 + y * 7 - z * 6)
      rockVertices.setXYZ(i, x * irregularity, y * irregularity * 0.66, z * irregularity)
    }
    rockGeometry.computeVertexNormals()
    const rockCount = mobile ? 180 : 340
    this.rubble = new THREE.InstancedMesh(rockGeometry, new THREE.MeshStandardMaterial({
      color: 0x49576a, roughness: 0.93, emissive: 0x111a28, emissiveIntensity: 0.6,
    }), rockCount)
    this.rubble.frustumCulled = false
    // The seed attributes are immutable. The GPU reconstructs the same
    // ballistic trajectory at every scroll position in either direction.
    const launch = new Float32Array(rockCount * 4), seedData = new Float32Array(rockCount * 4)
    for (let i = 0; i < rockCount; i++) {
      const heading = (i % 2) * Math.PI + WAVE_ANGLE + (random() - .5) * (i % 3 === 0 ? 3.1 : 1.1)
      const scale = .005 + Math.pow(random(), 3) * .029
      const speed = (1.3 + 2.8 * random()) * (1. - scale * 12)
      launch.set([Math.cos(heading), Math.sin(heading), random() * 1.62 - .81, speed], i * 4)
      seedData.set([scale * radius, .24 * random(), .47 + random() * .27, random() * Math.PI * 2], i * 4)
    }
    rockGeometry.setAttribute('aEjecta', new THREE.InstancedBufferAttribute(launch, 4))
    rockGeometry.setAttribute('aTiming', new THREE.InstancedBufferAttribute(seedData, 4))
    this.rubble.material.onBeforeCompile = shader => {
      shader.uniforms.uProgress = this.points.material.uniforms.uProgress
      shader.uniforms.uRadius = this.points.material.uniforms.uRadius
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vEmber;')
        .replace('#include <opaque_fragment>', `
          float grazing = 1. - abs(dot(normal, normalize(vViewPosition)));
          outgoingLight += vec3(.065,.24,.51) * vEmber * (.19 + .81 * grazing);
          #include <opaque_fragment>
        `)
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `
          #include <common>
          uniform float uProgress, uRadius;
          attribute vec4 aEjecta, aTiming;
          varying float vEmber;
          vec3 tumble(vec3 v, vec3 axis, float a) {
            return v * cos(a) + cross(axis, v) * sin(a) + axis * dot(axis, v) * (1. - cos(a));
          }
        `)
        .replace('#include <beginnormal_vertex>', `
          #include <beginnormal_vertex>
          float age = clamp((uProgress - aTiming.y) / aTiming.z, 0., 1.);
          vec3 axis = normalize(vec3(aEjecta.y, -aEjecta.x, aEjecta.z));
          float inertia = smoothstep(.005, .034, aTiming.x / uRadius);
          vEmber = (1. - smoothstep(.04, .41 + .22 * inertia, age)) * (.62 + .27 * cos(aTiming.w));
          float spin = aTiming.w + age * (2.2 + aEjecta.w * 1.6) * (1. - .44 * inertia);
          objectNormal = tumble(objectNormal, axis, spin);
        `)
        .replace('#include <begin_vertex>', `
          #include <begin_vertex>
          float travel = age * (1.55 - age * .55) * (1. - .22 * inertia);
          float scale = aTiming.x * smoothstep(0., .12, age) * (1. - smoothstep(.55, 1., age));
          vec3 center = vec3(aEjecta.xy * (.33 + travel * aEjecta.w), aEjecta.z * (.76 + travel));
          vec2 tangent = vec2(-aEjecta.y, aEjecta.x);
          center.xy += tangent * sin(aTiming.w) * travel * travel * (.39 - .26 * inertia);
          center.z += .17 * sin(3.14159265 * age) * aEjecta.z;
          center.y += ${WAVE_HEIGHT};
          transformed = tumble(position, axis, spin) * scale + center * uRadius;
        `)
    }
    this.rubble.material.customProgramCacheKey = () => 'ballistic-basalt-chips-v2'
    this.group.add(this.rubble)
  }

  setProgress(progress, skip) {
    const pose = burstPose(progress)
    this.wave.visible = pose.flash > 0
    this.core.visible = pose.fragmentGlow > 0
    this.pressure.visible = pose.shock > 0
    this.points.visible = pose.debris > 0 && pose.debris < 1
    this.rubble.visible = this.points.visible
    this.group.visible = !skip && (this.wave.visible || this.core.visible || this.pressure.visible || this.points.visible)
    if (!this.group.visible) return
    this.wave.material.uniforms.uFlash.value = pose.flash
    this.core.material.uniforms.uHeat.value = pose.fragmentGlow * .37
    this.core.scale.setScalar(.74 + .47 * pose.expansion)
    this.pressure.material.uniforms.uShock.value = pose.shock
    this.pressure.material.uniforms.uExpansion.value = pose.expansion
    this.points.material.uniforms.uProgress.value = pose.debris
  }

  faceView(camera, pixelRatio, impact = 0) {
    if (!this.group.visible) return
    this.billboard.quaternion.copy(this.group.quaternion).invert().multiply(camera.quaternion)
    this.points.material.uniforms.uPixelRatio.value = pixelRatio
    this.wave.material.uniforms.uImpact.value = impact
  }

  dispose() {
    this.group.removeFromParent()
    this.pressure.material.dispose()
    this.rubble.dispose()
    for (const mesh of [this.wave, this.points, this.core, this.rubble]) {
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
  }
}
