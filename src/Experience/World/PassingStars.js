import * as THREE from 'three'

// Fixed world-space trajectories. Camera rotation changes only their projection,
// so a user can turn to follow a star after it leaves the initial viewport.
export default class PassingStars {
  constructor(experience) {
    this.experience = experience
    this.motion = matchMedia('(prefers-reduced-motion: reduce)')
    this.count = experience.sizes.width < 768 ? 8 : 12
    this.stars = Array.from({ length: this.count }, () => ({
      active: false, age: 0, lifetime: 0,
      origin: new THREE.Vector3(), velocity: new THREE.Vector3(),
    }))
    this.clock = 0
    this.nextSpawn = 0.7
    this.sequence = 0
    this.right = new THREE.Vector3()
    this.up = new THREE.Vector3()
    this.forward = new THREE.Vector3()
    this.head = new THREE.Vector3()
    this.group = new THREE.Group()
    this.group.name = 'World_Passing_Stars'
    experience.scene.add(this.group)
    this.createGeometry()
  }

  createGeometry() {
    this.geometry = new THREE.BufferGeometry()
    this.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.count * 6), 3).setUsage(THREE.DynamicDrawUsage))
    this.geometry.setAttribute('aOpacity', new THREE.BufferAttribute(new Float32Array(this.count * 2), 1).setUsage(THREE.DynamicDrawUsage))
    this.material = new THREE.ShaderMaterial({
      vertexShader: `
        attribute float aOpacity;
        varying float vOpacity;
        void main() {
          vOpacity = aOpacity;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        varying float vOpacity;
        void main() { gl_FragColor = vec4(0.72, 1.02, 1.5, vOpacity); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    })
    this.lines = new THREE.LineSegments(this.geometry, this.material)
    this.lines.frustumCulled = false
    this.group.add(this.lines)

    this.headGeometry = new THREE.BufferGeometry()
    this.headGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.count * 3), 3).setUsage(THREE.DynamicDrawUsage))
    this.headGeometry.setAttribute('aOpacity', new THREE.BufferAttribute(new Float32Array(this.count), 1).setUsage(THREE.DynamicDrawUsage))
    this.headMaterial = new THREE.ShaderMaterial({
      uniforms: { uPixelRatio: { value: this.experience.sizes.pixelRatio } },
      vertexShader: `
        attribute float aOpacity;
        uniform float uPixelRatio;
        varying float vOpacity;
        void main() {
          vec4 p = modelViewMatrix * vec4(position, 1.0);
          vOpacity = aOpacity;
          gl_PointSize = 3.6 * uPixelRatio * clamp(65.0 / max(length(p.xyz), 1.0), 0.6, 1.3);
          gl_Position = projectionMatrix * p;
        }`,
      fragmentShader: `
        varying float vOpacity;
        void main() {
          float r = length(gl_PointCoord - 0.5) * 2.0;
          float glow = exp(-r * r * 5.5) * (1.0 - smoothstep(0.7, 1.0, r));
          gl_FragColor = vec4(1.3, 1.6, 2.0, glow * vOpacity);
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    })
    this.heads = new THREE.Points(this.headGeometry, this.headMaterial)
    this.heads.frustumCulled = false
    this.group.add(this.heads)
    this.group.visible = false
  }

  spawn(random = Math.random) {
    const star = this.stars.find(item => !item.active)
    if (!star) return
    const camera = this.experience.camera.instance
    this.right.set(1, 0, 0).applyQuaternion(camera.quaternion)
    this.up.set(0, 1, 0).applyQuaternion(camera.quaternion)
    this.forward.set(0, 0, -1).applyQuaternion(camera.quaternion)
    const depth = 55 + random() * 35
    const halfHeight = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)) * depth
    const sign = this.sequence++ % 3 === 0 ? -1 : 1
    star.origin.copy(camera.position).addScaledVector(this.forward, depth)
      .addScaledVector(this.right, -sign * halfHeight * camera.aspect * (0.65 + random() * 0.4))
      .addScaledVector(this.up, (random() - 0.5) * halfHeight * 1.5)
    star.velocity.copy(this.right).multiplyScalar(sign)
      .addScaledVector(this.up, sign * (0.25 + random() * 0.5))
      .addScaledVector(this.forward, 0.12 + random() * 0.18)
      .normalize().multiplyScalar(12 + random() * 9)
    star.age = 0
    star.lifetime = 5.5 + random() * 2
    star.active = true
  }

  update() {
    if (this.destroyed) return
    const { ready, intro, time, camera, sizes } = this.experience
    if (!ready || intro?.active || this.motion.matches) {
      this.group.visible = false
      this.clock = 0
      this.nextSpawn = 0.7
      this.stars.forEach(star => { star.active = false })
      return
    }
    if (document.hidden) return
    const dt = Math.min(time.delta, 64) / 1000
    this.clock += dt
    if (this.clock >= this.nextSpawn) {
      this.spawn()
      this.nextSpawn = this.clock + 1.5 + Math.random() * 0.9
    }
    if (!this.group.visible && !this.stars.some(star => star.active)) return
    let visible = false
    this.headMaterial.uniforms.uPixelRatio.value = sizes.pixelRatio
    const positions = this.geometry.attributes.position
    const opacity = this.geometry.attributes.aOpacity
    const heads = this.headGeometry.attributes.position
    const headOpacity = this.headGeometry.attributes.aOpacity
    this.stars.forEach((star, i) => {
      let fade = 0
      if (star.active) {
        star.age += dt
        if (star.age >= star.lifetime) star.active = false
        else {
          this.head.copy(star.origin).addScaledVector(star.velocity, star.age)
          const nearFade = THREE.MathUtils.smoothstep(this.head.distanceTo(camera.instance.position), 3, 12)
          fade = THREE.MathUtils.smoothstep(star.age, 0, 0.45)
            * (1 - THREE.MathUtils.smoothstep(star.age, star.lifetime - 1, star.lifetime)) * nearFade
          heads.setXYZ(i, this.head.x, this.head.y, this.head.z)
          positions.setXYZ(i * 2, this.head.x, this.head.y, this.head.z)
          this.head.addScaledVector(star.velocity, -0.13)
          positions.setXYZ(i * 2 + 1, this.head.x, this.head.y, this.head.z)
        }
      }
      visible ||= star.active
      opacity.setX(i * 2, fade * 0.65)
      opacity.setX(i * 2 + 1, 0)
      headOpacity.setX(i, fade)
    })
    this.group.visible = visible
    positions.needsUpdate = opacity.needsUpdate = true
    heads.needsUpdate = headOpacity.needsUpdate = true
  }

  destroy() {
    this.destroyed = true
    this.group.removeFromParent()
    this.geometry.dispose()
    this.material.dispose()
    this.headGeometry.dispose()
    this.headMaterial.dispose()
  }
}
