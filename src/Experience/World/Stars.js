import * as THREE from 'three'
import Experience from '../Experience.js'

export default class Stars {
  constructor() {
    this.experience = new Experience()
    this.scene = this.experience.scene
    this.setGeometry()
    this.setMaterial()
    this.points = new THREE.Points(this.geometry, this.material)
    this.scene.add(this.points)
  }

  setGeometry() {
    this.count = 2400
    const positions = new Float32Array(this.count * 3)
    const colors = new Float32Array(this.count * 3)
    const sizes = new Float32Array(this.count)
    const brightness = new Float32Array(this.count)
    // Mostly neutral stars, with cool, gold and rose accents.
    const palette = ['#f0f3ff', '#a6caff', '#ffe0ad', '#ffb6a2', '#fff4dc']
      .map(value => new THREE.Color(value))
    for (let i = 0; i < this.count; i++) {
      const radius = 65 + Math.random() * 45
      const theta = Math.random() * Math.PI * 2
      const z = Math.random() * 2 - 1
      const ring = Math.sqrt(1 - z * z)
      positions.set([radius * ring * Math.cos(theta), radius * z, radius * ring * Math.sin(theta)], i * 3)
      const choice = Math.random()
      const color = palette[choice < 0.55 ? 0 : choice < 0.73 ? 1 : choice < 0.87 ? 2 : choice < 0.95 ? 3 : 4]
      color.toArray(colors, i * 3)
      const prominent = Math.random() > 0.975
      sizes[i] = prominent ? 7 + Math.random() * 3.5 : 1.8 + Math.pow(Math.random(), 2) * 3.8
      brightness[i] = prominent ? 2.0 : 0.5 + Math.random() * 0.85
    }
    this.geometry = new THREE.BufferGeometry()
    this.geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    this.geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    this.geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1))
    this.geometry.setAttribute('aBrightness', new THREE.BufferAttribute(brightness, 1))
  }

  setMaterial() {
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uOpacity: { value: 1 },
        uPixelRatio: { value: this.experience.sizes.pixelRatio },
      },
      vertexShader: `
        attribute vec3 color;
        attribute float aSize;
        attribute float aBrightness;
        uniform float uPixelRatio;
        varying vec3 vColor;
        varying float vBrightness;
        void main() {
          vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
          vColor = color;
          vBrightness = aBrightness;
          gl_PointSize = aSize * uPixelRatio * clamp(85.0 / length(viewPosition.xyz), 0.65, 1.5);
          gl_Position = projectionMatrix * viewPosition;
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        varying vec3 vColor;
        varying float vBrightness;
        void main() {
          float radius = length(gl_PointCoord - 0.5) * 2.0;
          if (radius > 1.0) discard;
          float core = exp(-radius * radius * 13.0);
          float halo = exp(-radius * radius * 5.0) * 0.24;
          float alpha = (core + halo) * (1.0 - smoothstep(0.7, 1.0, radius)) * uOpacity;
          gl_FragColor = vec4(vColor * vBrightness, alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  }

  setReveal(value) {
    this.points.visible = value > 0
    // Match the calm Intro sky brightness across the entire experience.
    this.material.uniforms.uOpacity.value = value * 0.375
  }

  update() {
    this.material.uniforms.uPixelRatio.value = this.experience.sizes.pixelRatio
  }

  dispose() {
    this.points.removeFromParent()
    this.geometry.dispose()
    this.material.dispose()
  }
}
