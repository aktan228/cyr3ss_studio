import * as THREE from 'three'
import { starVertex, starFragment } from './GalaxyShaders.js'

// An artistic view from the outer Milky Way: surrounding dust and a partial arm.
// This is an environment, distinct from the distant M81 galaxy.
export default class MilkyWay {
  constructor(experience, reveal) {
    this.experience = experience
    this.reveal = reveal
    this.group = new THREE.Group()
    this.group.name = 'Milky_Way_Outskirts'
    experience.scene.add(this.group)
    this.normal = new THREE.Vector3(0.46, 0.83, 0.31).normalize()
    this.uniforms = {
      uReveal: reveal,
      uNormal: { value: this.normal },
      uPixelRatio: { value: experience.sizes.pixelRatio },
    }
    this.geometry = new THREE.SphereGeometry(145, 48, 32)
    this.material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        varying vec3 vDirection;
        void main() {
          vDirection = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uReveal;
        uniform vec3 uNormal;
        varying vec3 vDirection;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) {
          vec2 cell = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(cell), hash(cell + vec2(1,0)), f.x),
                     mix(hash(cell + vec2(0,1)), hash(cell + vec2(1,1)), f.x), f.y);
        }
        float fbm(vec2 p) {
          float value = 0.0, weight = 0.5;
          for (int i = 0; i < 4; i++) {
            value += noise(p) * weight;
            p = mat2(0.8, -0.6, 0.6, 0.8) * p * 2.03 + 7.8;
            weight *= 0.5;
          }
          return value;
        }
        void main() {
          vec3 d = normalize(vDirection);
          vec2 p = vec2(d.x + d.z * 0.65, d.y + d.z * 0.30);
          float cloud = fbm(p * 18.0 + 21.7);
          float latitude = dot(d, uNormal) + (cloud - 0.5) * 0.08;
          float arm = exp(-pow(latitude / 0.17, 2.0));
          float haze = exp(-pow(latitude / 0.52, 2.0));
          float clumps = smoothstep(0.18, 0.72, cloud);
          float dust = noise(p * 31.0 + cloud * 3.0);
          float lanes = mix(0.45, 1.0, smoothstep(0.26, 0.62, dust));
          float grains = noise(p * 700.0);
          float density = (0.20 + arm * 0.45 + haze * 0.30) * clumps * lanes;
          // Deep navy space with fine stellar dust and low-contrast galactic structure.
          // No smoke silhouette or circular clearing around the foreground planet.
          vec3 navy = vec3(0.004, 0.009, 0.026);
          navy += vec3(0.008, 0.017, 0.032) * density;
          navy += vec3(0.004, 0.008, 0.015) * grains * (0.30 + density);
          float distantStars = pow(noise(p * 1500.0 + 87.4), 28.0);
          navy += vec3(0.16, 0.23, 0.34) * distantStars * (0.20 + arm);
          gl_FragColor = vec4(navy, uReveal);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    })
    this.sky = new THREE.Mesh(this.geometry, this.material)
    // Blue space replaces the removed heavy full-screen smoke.
    this.sky.visible = true
    this.sky.renderOrder = -110
    this.group.add(this.sky)
    this.buildStars()
  }

  buildStars() {
    let seed = 15102026
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return seed / 4294967296
    }
    const positions = [], colors = [], sizes = [], brightness = []
    const axis = new THREE.Vector3().crossVectors(this.normal, new THREE.Vector3(0, 0, 1)).normalize()
    const side = new THREE.Vector3().crossVectors(this.normal, axis).normalize()
    const direction = new THREE.Vector3()
    const color = new THREE.Color()
    const count = this.experience.sizes.width < 768 ? 2800 : 4800
    for (let i = 0; i < count; i++) {
      const angle = random() * Math.PI * 2
      const latitude = THREE.MathUtils.clamp(Math.sqrt(-2 * Math.log(Math.max(0.00001, random())))
        * Math.cos(random() * Math.PI * 2) * 0.085, -0.3, 0.3)
      direction.copy(axis).multiplyScalar(Math.cos(angle)).addScaledVector(side, Math.sin(angle))
        .multiplyScalar(Math.cos(latitude)).addScaledVector(this.normal, Math.sin(latitude))
      positions.push(...direction.clone().multiplyScalar(120 + random() * 23).toArray())
      color.set(random() < 0.85 ? '#aac8ec' : '#e6e4dc')
      color.toArray(colors, colors.length)
      sizes.push(0.55 + Math.pow(random(), 3) * 1.8)
      brightness.push((0.09 + random() * 0.25) * (direction.z < -0.9 ? 0.4 : 1))
    }
    this.starGeometry = new THREE.BufferGeometry()
    this.starGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    this.starGeometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    this.starGeometry.setAttribute('aSize', new THREE.Float32BufferAttribute(sizes, 1))
    this.starGeometry.setAttribute('aBrightness', new THREE.Float32BufferAttribute(brightness, 1))
    this.starMaterial = new THREE.ShaderMaterial({
      uniforms: this.uniforms, vertexShader: starVertex, fragmentShader: starFragment,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    })
    this.stars = new THREE.Points(this.starGeometry, this.starMaterial)
    this.stars.renderOrder = -109
    this.group.add(this.stars)
  }

  update() {
    this.group.visible = this.reveal.value > 0
    this.uniforms.uPixelRatio.value = this.experience.sizes.pixelRatio
  }

  dispose() {
    this.group.removeFromParent()
    this.geometry.dispose()
    this.material.dispose()
    this.starGeometry.dispose()
    this.starMaterial.dispose()
  }
}
