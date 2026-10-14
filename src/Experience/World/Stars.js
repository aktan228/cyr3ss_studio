import * as THREE from 'three'
import Experience from '../Experience.js'

export default class Stars {
  constructor() {
    this.experience = new Experience()
    this.scene = this.experience.scene

    this.setGeometry()
    this.setMaterial()
    this.setPoints()
  }

  setGeometry() {
    this.count = 2500
    this.positions = new Float32Array(this.count * 3)
    this.colors = new Float32Array(this.count * 3)
    this.scales = new Float32Array(this.count)

    for (let i = 0; i < this.count; i++) {
      const i3 = i * 3
      // Spherical distribution around the scene
      const radius = 15 + Math.random() * 45
      const theta = Math.random() * Math.PI * 2
      const phi = Math.acos((Math.random() * 2) - 1)

      this.positions[i3] = radius * Math.sin(phi) * Math.cos(theta)
      this.positions[i3 + 1] = radius * Math.sin(phi) * Math.sin(theta)
      this.positions[i3 + 2] = radius * Math.cos(phi)

      // Color variation: 80% white/cyan, 20% vibrant CYR3S blue
      if (Math.random() > 0.3) {
        this.colors[i3] = 0.8 + Math.random() * 0.2
        this.colors[i3 + 1] = 0.9 + Math.random() * 0.1
        this.colors[i3 + 2] = 1.0
      } else {
        this.colors[i3] = 0.0
        this.colors[i3 + 1] = 0.5 + Math.random() * 0.4
        this.colors[i3 + 2] = 1.0
      }

      this.scales[i] = Math.random() * 2.5 + 0.5
    }

    this.geometry = new THREE.BufferGeometry()
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3))
    this.geometry.setAttribute('color', new THREE.BufferAttribute(this.colors, 3))
    this.geometry.setAttribute('aScale', new THREE.BufferAttribute(this.scales, 1))
  }

  setMaterial() {
    // Generate soft circular glow texture dynamically
    const canvas = document.createElement('canvas')
    canvas.width = 64
    canvas.height = 64
    const ctx = canvas.getContext('2d')
    const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
    gradient.addColorStop(0, 'rgba(255, 255, 255, 1)')
    gradient.addColorStop(0.3, 'rgba(0, 180, 255, 0.8)')
    gradient.addColorStop(0.7, 'rgba(0, 100, 255, 0.2)')
    gradient.addColorStop(1, 'rgba(0, 0, 0, 0)')
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, 64, 64)

    const texture = new THREE.CanvasTexture(canvas)

    this.material = new THREE.PointsMaterial({
      size: 0.35,
      map: texture,
      transparent: true,
      vertexColors: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  }

  setPoints() {
    this.points = new THREE.Points(this.geometry, this.material)
    this.scene.add(this.points)
  }

  update() {
    // Starfield remains stable in space for a calm, cinematic look
  }
}
