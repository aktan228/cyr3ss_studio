import * as THREE from 'three'
import { fissureField, WAVE_ANGLE, WAVE_HEIGHT } from './PlanetFissure.js'

const smooth = THREE.MathUtils.smootherstep
const waveX = Math.cos(WAVE_ANGLE)
const waveY = Math.sin(WAVE_ANGLE)
const wavePlaneSize = 13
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
    vec2 p = vField - vec2(0.0, ${2 * WAVE_HEIGHT / wavePlaneSize});
    vec2 along = vec2(dot(p, vec2(${waveX}, ${waveY})), dot(p, vec2(${-waveY}, ${waveX})));
    vec2 beam = along * vec2(3.8, 27.0);
    vec2 haze = along * vec2(3.2, 9.5);
    float core = exp(-dot(beam, beam));
    float halo = exp(-dot(haze, haze));
    float rim = exp(-abs(length(vField) - 0.154) * 82.0);
    vec3 light = vec3(0.13, 0.36, 1.0) * (core * 0.26 + halo * 0.18 + rim * 0.09) * uFlash;
    light += vec3(0.40, 0.75, 1.0) * (core * 1.28 + halo * 0.25) * uImpact;
    gl_FragColor = vec4(light, 1.0);
  }
`

const pressureFragment = `
  uniform float uShock, uExpansion;
  varying vec2 vField;
  void main() {
    float stream = vField.y + sin(vField.x * 49.0) * 0.013 + sin(vField.x * 173.0) * 0.004;
    float span = abs(vField.x) / mix(0.31, 0.79, uExpansion);
    float along = exp(-span * span * 2.2) * (1.0 - smoothstep(0.58, 1.0, abs(vField.x)));
    float width = mix(0.17, 0.30, uExpansion);
    float turbulence = 0.66 + 0.22 * sin(vField.x * 78.0 + stream * 44.0) * cos(stream * 127.0);
    float front = exp(-abs(stream) * 19.0);
    float wake = exp(-abs(stream) / width) * (1.0 - smoothstep(0.46, 0.85, abs(stream)));
    vec3 light = vec3(0.50, 0.77, 1.0) * front * 0.62;
    light += vec3(0.065, 0.27, 0.84) * wake * 0.49;
    gl_FragColor = vec4(light * along * turbulence * uShock, 1.0);
  }
`

const debrisVertex = `
  uniform float uProgress, uRadius, uPixelRatio;
  attribute vec4 aDebris;
  varying float vLight, vDust, vSeed;
  void main() {
    float lifetime = aDebris.z;
    float age = clamp((uProgress - aDebris.y) / lifetime, 0.0, 1.0);
    float travel = 1.0 - pow(1.0 - age, 1.65);
    vec3 center = (position * (0.52 + travel * aDebris.x) + vec3(0.0, ${WAVE_HEIGHT}, 0.0)) * uRadius;
    vec4 view = modelViewMatrix * vec4(center, 1.0);
    vDust = aDebris.w;
    vSeed = aDebris.x;
    vLight = smoothstep(0.0, 0.09, age) * (1.0 - smoothstep(0.33, 1.0, age));
    float diameter = mix(4.0 + vSeed * 5.5, 31.0 + 20.0 * age, vDust) * uRadius / max(2.0, -view.z);
    gl_PointSize = clamp(diameter, 1.2, mix(8.0, 11.0, vDust)) * uPixelRatio;
    gl_Position = projectionMatrix * view;
  }
`

const debrisFragment = `
  varying float vLight, vDust, vSeed;
  void main() {
    vec2 p = gl_PointCoord * 2.0 - 1.0;
    float r = length(p);
    float a = atan(p.y, p.x);
    float edge = 0.68 + 0.12 * sin(a * 3.0 + vSeed) + 0.07 * cos(a * 5.0);
    float chip = (1.0 - smoothstep(edge - 0.17, edge, r)) * (0.68 + 0.25 * p.y);
    float dust = exp(-r * r * 3.8) * (1.0 - smoothstep(0.66, 1.0, r)) * 0.32;
    vec3 color = mix(vec3(0.31, 0.58, 0.94), vec3(0.25, 0.48, 0.84), vDust);
    gl_FragColor = vec4(color, mix(chip, dust, vDust) * vLight);
  }
`

export default class PlanetBurst {
  constructor(radius, mobile, homeQuaternion = new THREE.Quaternion()) {
    this.radius = radius
    this.group = new THREE.Group()
    this.group.name = 'C3 core, shockwave and ejecta'
    this.group.visible = false
    this.wave = new THREE.Mesh(new THREE.PlaneGeometry(radius * wavePlaneSize, radius * wavePlaneSize), new THREE.ShaderMaterial({
      uniforms: { uFlash: { value: 0 }, uImpact: { value: 0 } },
      vertexShader: burstPlaneVertex, fragmentShader: flashFragment,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }))
    this.pressure = new THREE.Mesh(this.wave.geometry, new THREE.ShaderMaterial({
      uniforms: { uShock: { value: 0 }, uExpansion: { value: 0 } },
      vertexShader: burstPlaneVertex, fragmentShader: pressureFragment,
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    }))
    // A nearly edge-on plane passes through the planet with both near and far ejecta.
    this.pressure.rotation.set(1.29, 0, WAVE_ANGLE, 'ZYX')
    this.pressure.position.y = radius * WAVE_HEIGHT
    this.pressure.quaternion.premultiply(homeQuaternion)
    this.pressure.position.applyQuaternion(homeQuaternion)
    this.group.add(this.pressure)
    this.wave.position.z = -radius * 0.32
    this.billboard = new THREE.Group()
    this.billboard.add(this.wave)
    this.group.add(this.billboard)

    this.core = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.91, mobile ? 24 : 40, mobile ? 16 : 28), new THREE.ShaderMaterial({
      uniforms: { uHeat: { value: 0 }, uRadius: { value: radius } },
      vertexShader: `
        uniform float uRadius;
        varying vec3 vCore;
        void main() {
          vCore = position / uRadius;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uHeat;
        varying vec3 vCore;
        ${fissureField}
        void main() {
          float d = fissureDistance(vCore.xy);
          float narrow = exp(-d * d * 115.0);
          float falloff = exp(-d * d * 19.0 - vCore.x * vCore.x * 0.65);
          float turbulence = 0.78 + 0.22 * sin(vCore.x * 37.0 + sin(vCore.z * 32.0)) * cos(vCore.y * 48.0);
          float glow = (0.21 * falloff + 0.88 * narrow) * uHeat * turbulence;
          gl_FragColor = vec4(mix(vec3(0.07, 0.29, 0.92), vec3(0.77, 0.91, 1.0), clamp(glow, 0.0, 1.0)), clamp(glow, 0.0, 1.0));
        }
      `,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }))
    this.core.quaternion.copy(homeQuaternion)
    this.group.add(this.core)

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
    this.points = new THREE.Points(geometry, new THREE.ShaderMaterial({
      uniforms: { uProgress: { value: 0 }, uRadius: { value: radius }, uPixelRatio: { value: 1 } },
      vertexShader: debrisVertex, fragmentShader: debrisFragment,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }))
    this.points.frustumCulled = false
    this.points.quaternion.copy(homeQuaternion)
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
    this.rubble.quaternion.copy(homeQuaternion)
    this.rubble.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    this.rockPose = new THREE.Object3D()
    this.rocks = Array.from({ length: rockCount }, () => ({
      start: (random() * 2 - 1) * 0.95,
      depth: (random() * 2 - 1) * 0.98,
      spread: (random() * 2 - 1) * 0.46,
      speed: 0.45 + random() * 2.7,
      size: 0.014 + Math.pow(random(), 2.6) * 0.061,
      turn: random() * Math.PI * 2,
      delay: random() * 0.13,
    }))
    // A handful of larger chips lift from the near face of the diagonal cut.
    this.rocks.slice(0, mobile ? 10 : 16).forEach((rock, index) => {
      rock.start = (index % 2 ? -1 : 1) * (0.20 + random() * 0.56)
      rock.depth = Math.sqrt(1 - rock.start * rock.start) + 0.07
      rock.spread *= 0.42
      rock.speed = 0.8 + random() * 0.8
      rock.size = 0.095 + random() * 0.075
      rock.delay = 0.19 + random() * 0.055
      rock.foreground = true
    })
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
    this.core.material.uniforms.uHeat.value = pose.fragmentGlow * 1.35
    this.pressure.material.uniforms.uShock.value = pose.shock
    this.pressure.material.uniforms.uExpansion.value = pose.expansion
    this.points.material.uniforms.uProgress.value = pose.debris
    if (!this.rubble.visible || this.rubbleProgress === pose.debris) return
    this.rubbleProgress = pose.debris
    const rockPose = this.rockPose
    for (const [i, rock] of this.rocks.entries()) {
      const age = THREE.MathUtils.clamp((pose.debris - rock.delay) / 0.87, 0, 1)
      const along = rock.start + Math.sign(rock.start) * rock.speed * age
      const spread = rock.spread * (0.19 + age * 0.86)
      const size = rock.size * smooth(age, 0.0, 0.10) * (1 - smooth(age, 0.57, 1))
      rockPose.position.set(waveX * along - waveY * spread, waveY * along + waveX * spread + WAVE_HEIGHT,
        rock.depth * ((rock.foreground ? 1 : 0.89) + age * 1.7)).multiplyScalar(this.radius)
      rockPose.rotation.set(rock.turn + age * 3, rock.turn * 1.7 - age * 5, rock.start + age * 4)
      rockPose.scale.set(size * 1.45, size * 0.83, size).multiplyScalar(this.radius)
      rockPose.updateMatrix()
      this.rubble.setMatrixAt(i, rockPose.matrix)
    }
    this.rubble.instanceMatrix.needsUpdate = true
  }

  faceView(camera, pixelRatio, impact = 0) {
    if (!this.group.visible) return
    this.billboard.quaternion.copy(camera.quaternion)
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
