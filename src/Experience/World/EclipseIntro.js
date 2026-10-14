import * as THREE from 'three'
import { Config } from '../Config.js'

const ease = (time, start, end) => THREE.MathUtils.smoothstep(time, start, end)

export default class EclipseIntro {
  constructor(experience) {
    this.experience = experience
    this.planet = experience.world.planetCore
    this.environment = experience.world.environment
    this.stars = experience.world.stars
    this.nebula = experience.world.nebula
    this.elapsed = 0
    this.active = false
    this.done = false
    this.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
    this.background = new THREE.Color(Config.colors.bg)
    this.black = new THREE.Color(0)
    this.planet.group.visible = false
    this.stars.points.visible = false
    experience.renderer.instance.setClearColor(0x000000)
    this.createRim()
    this.motionChanged = () => { if (this.active && this.reducedMotion.matches) this.finish() }
    this.reducedMotion.addEventListener('change', this.motionChanged)
  }

  createRim() {
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uSweep: { value: 0 },
        uOpacity: { value: 0 },
      },
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vView;
        varying vec3 vLocal;
        void main() {
          vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vView = -viewPosition.xyz;
          vLocal = position;
          gl_Position = projectionMatrix * viewPosition;
        }
      `,
      fragmentShader: `
        uniform float uSweep;
        uniform float uOpacity;
        varying vec3 vNormal;
        varying vec3 vView;
        varying vec3 vLocal;
        void main() {
          float facing = abs(dot(normalize(vNormal), normalize(vView)));
          float edge = 1.0 - facing;
          float rim = pow(edge, 14.0);
          float halo = pow(edge, 5.0) * 0.12;
          float angle = mod(atan(vLocal.y, vLocal.x) + 4.712389, 6.283185) / 6.283185;
          float trail = 1.0 - smoothstep(uSweep - 0.025, uSweep + 0.015, angle);
          float head = exp(-pow((angle - uSweep) * 38.0, 2.0));
          float strength = (rim + halo) * (trail * 0.68 + head * 2.4) * uOpacity;
          gl_FragColor = vec4(vec3(0.28, 0.62, 1.0) * (1.0 + head), strength);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    this.rim = new THREE.Mesh(new THREE.SphereGeometry(1.78, 96, 64), this.material)
    this.rim.visible = false
    this.experience.scene.add(this.rim)
  }

  fitCamera() {
    const camera = this.experience.camera
    const halfFov = THREE.MathUtils.degToRad(camera.instance.fov / 2)
    const desktop = this.experience.sizes.width >= 1024
    const minimumDistance = desktop ? 7.2 : 5.5
    const coverage = desktop ? 0.65 : 0.8
    const distance = Math.max(minimumDistance, 1.85 / (Math.tan(halfFov) * Math.min(1, camera.instance.aspect) * coverage))
    camera.distance = distance
    camera.targetDistance = distance
    camera.updateCameraTransform()
  }

  start() {
    if (this.active || this.done) return
    this.fitCamera()
    this.active = true
    this.planet.group.visible = true
    this.stars.points.visible = true
    this.rim.visible = true
    document.body.dataset.intro = 'eclipse'
    this.apply(0)
    if (this.reducedMotion.matches) this.finish()
  }

  apply(time) {
    const surface = ease(time, 1.9, 4.1)
    const core = ease(time, 2.7, 4.4)
    const logo = ease(time, 2.65, 3.9)
    const space = ease(time, 2.8, 4.4)
    this.material.uniforms.uSweep.value = ease(time, 0.4, 2.5) * 1.04
    this.material.uniforms.uOpacity.value = ease(time, 0.3, 0.8) * (1 - ease(time, 2.5, 3.8))
    this.environment.ambientLight.intensity = 1.2 * surface
    this.environment.keyLight.intensity = 2.5 * surface
    this.environment.keyLight.position.set(THREE.MathUtils.lerp(-6, 5, surface), 5, THREE.MathUtils.lerp(-1, 5, surface))
    this.environment.rimLight.intensity = 3 * ease(time, 1.6, 3.6)
    this.planet.electricCore.setReveal(core)
    this.planet.setLogoReveal(logo)
    this.planet.debrisGroup.visible = time > 2.8
    this.stars.setReveal(space)
    this.nebula.setReveal(space)
    this.experience.renderer.instance.setClearColor(this.black.copy(this.background).multiplyScalar(space))
  }

  update() {
    if (!this.active || document.hidden) return
    // Progress uses elapsed time and pauses with the tab; no additional render loop.
    this.elapsed += Math.min(this.experience.time.delta, 100) / 1000
    const phase = this.elapsed < 0.8 ? 'eclipse' : this.elapsed < 2.5 ? 'rim' : 'reveal'
    if (document.body.dataset.intro !== phase) document.body.dataset.intro = phase
    this.apply(this.elapsed)
    if (this.elapsed >= 4.4) this.finish()
  }

  finish() {
    if (this.done) return
    this.done = true
    this.active = false
    this.apply(4.4)
    this.planet.group.visible = true
    this.stars.points.visible = true
    this.experience.scene.remove(this.rim)
    this.rim.geometry.dispose()
    this.material.dispose()
    this.reducedMotion.removeEventListener('change', this.motionChanged)
    this.experience.ready = true
    document.body.classList.add('scene-ready')
    document.body.dataset.intro = 'complete'
  }
}
