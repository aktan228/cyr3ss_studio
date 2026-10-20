import * as THREE from 'three'

export default class Asteroid {
  constructor() {
    this.group = new THREE.Group()
    this.group.name = 'Arrival_Asteroid'
    this.group.visible = false
    this.elapsed = 0
    const geometry = new THREE.IcosahedronGeometry(1, 20)
    const positions = geometry.attributes.position
    const normal = new THREE.Vector3(), colors = []
    const craters = [new THREE.Vector3(0.6, 0.3, 0.8).normalize(), new THREE.Vector3(-0.5, 0.7, 0.45).normalize(), new THREE.Vector3(0.1, -0.8, 0.6).normalize()]
    for (let i = 0; i < positions.count; i++) {
      normal.fromBufferAttribute(positions, i).normalize()
      const { x, y, z } = normal
      const broad = Math.sin(x * 3.8 + y * 2.2) * Math.cos(z * 3.4 - x) * 0.18
        + Math.sin(y * 5.1 - z * 2.3) * 0.10
      const ridges = Math.abs(Math.sin(x * 13 + z * 7) * Math.cos(y * 16 - x * 4))
      const grain = Math.sin(x * 54 + y * 31) * Math.cos(z * 47 + x * 22)
      let radius = 1 + broad + ridges * 0.055 + grain * 0.012
      for (const crater of craters) {
        const d = normal.distanceTo(crater)
        radius -= Math.exp(-d * d * 75) * 0.15
        radius += Math.exp(-Math.pow((d - 0.22) * 25, 2)) * 0.045
      }
      positions.setXYZ(i, x * radius * 1.22, y * radius * 0.88, z * radius * 0.93)
      const shade = 0.37 + ridges * 0.16 + grain * 0.025
      colors.push(shade * 0.90, shade * 0.95, shade)
    }
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    geometry.computeVertexNormals()
    this.material = new THREE.MeshStandardMaterial({ color: 0xa5afbd, vertexColors: true, roughness: 0.92, metalness: 0.12 })
    this.mesh = new THREE.Mesh(geometry, this.material)
    this.mesh.rotation.set(0.18, -0.35, -0.22)
    this.group.add(this.mesh)
  }

  setSurfaceTexture(texture) {
    this.material.map = texture
    this.material.needsUpdate = true
  }

  update(delta, reducedMotion) {
    if (!this.group.visible || document.hidden || reducedMotion) return
    this.elapsed += Math.min(delta, 64) / 1000
    this.mesh.rotation.y = -0.35 + Math.sin(this.elapsed * 0.16) * 0.1
    this.mesh.rotation.z = -0.22 + Math.sin(this.elapsed * 0.11) * 0.035
  }

  destroy() {
    this.mesh.geometry.dispose()
    this.material.dispose()
    this.group.removeFromParent()
  }
}
