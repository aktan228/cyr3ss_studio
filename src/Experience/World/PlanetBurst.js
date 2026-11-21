import * as THREE from 'three'

const smooth = THREE.MathUtils.smootherstep

export function burstPose(progress) {
  return {
    flash: smooth(progress, 0.386, 0.433) * (1 - smooth(progress, 0.449, 0.57)),
    shock: smooth(progress, 0.412, 0.485) * (1 - smooth(progress, 0.58, 0.79)),
    expansion: THREE.MathUtils.smoothstep(progress, 0.41, 0.77),
    debris: THREE.MathUtils.clamp((progress - 0.43) / 0.46, 0, 1),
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
  uniform float uFlash;
  varying vec2 vField;
  void main() {
    vec2 p = vField + vec2(0.056, -0.008);
    float core = exp(-dot(p * vec2(12.5, 6.3), p * vec2(12.5, 6.3)));
    float halo = exp(-dot(p * vec2(5.7, 4.8), p * vec2(5.7, 4.8)));
    vec3 light = vec3(0.94, 0.83, 1.0) * core * 2.1 + vec3(0.59, 0.15, 0.48) * halo * 0.50;
    gl_FragColor = vec4(light * uFlash, 1.0);
  }
`

const ringFragment = `
  uniform float uShock, uExpansion;
  varying vec2 vField;
  void main() {
    float radius = mix(0.145, 0.56, uExpansion);
    float distanceToFront = length(vField) - radius;
    float width = mix(0.013, 0.024, uExpansion);
    float front = exp(-pow(distanceToFront / width, 2.0));
    float wake = exp(-abs(distanceToFront + width * 0.45) / (width * 2.2));
    vec3 light = vec3(0.73, 0.84, 1.0) * front * 0.75;
    light += vec3(0.31, 0.44, 1.0) * wake * 0.32;
    gl_FragColor = vec4(light * uShock, 1.0);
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
    vec3 center = position * uRadius * (0.72 + travel * aDebris.x);
    vec4 view = modelViewMatrix * vec4(center, 1.0);
    vDust = aDebris.w;
    vSeed = aDebris.x;
    vLight = smoothstep(0.0, 0.09, age) * (1.0 - smoothstep(0.33, 1.0, age));
    float diameter = mix(6.0, 31.0 + 20.0 * age, vDust) * uRadius / max(2.0, -view.z);
    gl_PointSize = clamp(diameter, 1.2, mix(4.2, 11.0, vDust)) * uPixelRatio;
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
    vec3 color = mix(vec3(0.39, 0.58, 0.83), vec3(0.29, 0.53, 0.82), vDust);
    gl_FragColor = vec4(color, mix(chip, dust, vDust) * vLight);
  }
`

export default class PlanetBurst {
  constructor(radius, mobile) {
    this.radius = radius
    this.group = new THREE.Group()
    this.group.name = 'C3 shockwave and fine ejecta'
    this.group.visible = false
    this.wave = new THREE.Mesh(new THREE.PlaneGeometry(radius * 13, radius * 13), new THREE.ShaderMaterial({
      uniforms: { uFlash: { value: 0 } },
      vertexShader: burstPlaneVertex, fragmentShader: flashFragment,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }))
    this.ring = new THREE.Mesh(this.wave.geometry, new THREE.ShaderMaterial({
      uniforms: { uShock: { value: 0 }, uExpansion: { value: 0 } },
      vertexShader: burstPlaneVertex, fragmentShader: ringFragment,
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    }))
    // A tilted plane intersects the planet: the near arc passes in front, the far arc behind.
    this.ring.rotation.set(1.22, 0, 0.11, 'ZYX')
    this.wave.position.z = -radius * 0.32
    this.billboard = new THREE.Group()
    this.billboard.add(this.wave, this.ring)
    this.group.add(this.billboard)

    const count = mobile ? 280 : 540
    const directions = new Float32Array(count * 3)
    const properties = new Float32Array(count * 4)
    let seed = 293652
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return seed / 4294967296
    }
    for (let i = 0; i < count; i++) {
      const depth = random() * 2 - 1
      const angle = random() * Math.PI * 2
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
    this.points.renderOrder = 1
    this.group.add(this.points)
  }

  setProgress(progress, skip) {
    const pose = burstPose(progress)
    this.wave.visible = pose.flash > 0
    this.ring.visible = pose.shock > 0
    this.points.visible = pose.debris > 0 && pose.debris < 1
    this.group.visible = !skip && (this.wave.visible || this.ring.visible || this.points.visible)
    if (!this.group.visible) return
    this.wave.material.uniforms.uFlash.value = pose.flash
    this.ring.material.uniforms.uShock.value = pose.shock
    this.ring.material.uniforms.uExpansion.value = pose.expansion
    this.points.material.uniforms.uProgress.value = pose.debris
  }

  faceView(camera, pixelRatio) {
    if (!this.group.visible) return
    this.billboard.quaternion.copy(camera.quaternion)
    this.points.material.uniforms.uPixelRatio.value = pixelRatio
  }

  dispose() {
    this.group.removeFromParent()
    this.ring.material.dispose()
    for (const mesh of [this.wave, this.points]) {
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
  }
}
