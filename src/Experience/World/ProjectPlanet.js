import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

export default class ProjectPlanet {
  constructor() {
    this.group = new THREE.Group()
    this.group.name = 'NEXUS_Concept_Project'
    this.group.visible = false
    this.time = 0
    this.materials = []
    const metal = new THREE.MeshStandardMaterial({ color: 0x536271, metalness: 0.78, roughness: 0.38, vertexColors: true })
    const dark = new THREE.MeshStandardMaterial({ color: 0x08141c, metalness: 0.8, roughness: 0.34 })
    const light = new THREE.MeshStandardMaterial({ color: 0x22d9cf, emissive: 0x00bfae, emissiveIntensity: 1.8, roughness: 0.3 })
    this.materials.push(metal, dark, light)
    this.group.add(new THREE.Mesh(new THREE.SphereGeometry(1.29, 64, 40), dark))
    const panels = []
    const details = []
    const normal = new THREE.Vector3()
    const axis = new THREE.Vector3(0, 0, 1)
    // Curved metal panels with staggered joints, recessed equator and service blocks.
    for (let row = 0; row < 16; row++) {
      if (row === 7 || row === 8) continue
      const theta = row / 16 * Math.PI
      for (let col = 0; col < 32; col++) {
        const phi = (col + (row % 2) * 0.5) / 32 * Math.PI * 2
        const inset = 0.009
        const radius = 1.365 + 0.018 * Math.sin(row * 13 + col * 7)
        const panel = new THREE.SphereGeometry(radius, 4, 3, phi + inset, Math.PI * 2 / 32 - inset * 2,
          theta + inset, Math.PI / 16 - inset * 2)
        const shade = 0.67 + 0.28 * (0.5 + 0.5 * Math.sin(row * 71 + col * 29))
        const colors = new Float32Array(panel.attributes.position.count * 3)
        for (let i = 0; i < colors.length; i += 3) { colors[i] = shade; colors[i + 1] = shade; colors[i + 2] = shade }
        panel.setAttribute('color', new THREE.BufferAttribute(colors, 3))
        panels.push(panel)
        if ((row * 32 + col) % 5 === 0 && row > 1 && row < 14) {
          const centerPhi = phi + Math.PI / 32, centerTheta = theta + Math.PI / 32
          normal.set(-Math.sin(centerTheta) * Math.cos(centerPhi), Math.cos(centerTheta), Math.sin(centerTheta) * Math.sin(centerPhi))
          const block = new THREE.BoxGeometry(0.065, 0.11, 0.035)
          const matrix = new THREE.Matrix4().compose(normal.clone().multiplyScalar(radius + 0.016),
            new THREE.Quaternion().setFromUnitVectors(axis, normal), new THREE.Vector3(1,1,1))
          block.applyMatrix4(matrix)
          details.push(block)
        }
      }
    }
    this.group.add(new THREE.Mesh(mergeGeometries(panels), metal))
    panels.forEach(geometry => geometry.dispose())
    this.group.add(new THREE.Mesh(mergeGeometries(details), dark))
    details.forEach(geometry => geometry.dispose())
    for (const y of [-0.115, 0.115]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.303, 0.012, 6, 128), light)
      ring.rotation.x = Math.PI / 2
      ring.position.y = y
      this.group.add(ring)
    }
    // Recessed optical reactor: a distinct focal point, not another C3 badge.
    this.reactor = new THREE.Group()
    this.reactor.position.set(0.22, 0.30, 1.29)
    this.reactor.rotation.set(-0.20, 0.14, 0)
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.052, 10, 64), dark)
    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.255, 32, 24), dark)
    lens.scale.z = 0.22
    this.reactor.add(rim, lens)
    for (const radius of [0.22, 0.145, 0.065]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.009, 6, 64), light)
      ring.position.z = 0.07
      this.reactor.add(ring)
    }
    this.group.add(this.reactor)
    this.light = light
    this.body = new THREE.Group()
    while (this.group.children.length) this.body.add(this.group.children[0])
    this.body.rotation.z = -0.23
    this.group.add(this.body)
  }

  update(delta, reducedMotion) {
    if (!this.group.visible || document.hidden || reducedMotion) return
    this.time += Math.min(delta, 64) / 1000
    this.body.rotation.y = Math.sin(this.time * 0.16) * 0.13
    this.body.rotation.z = -0.23 + Math.sin(this.time * 0.23) * 0.025
    this.light.emissiveIntensity = 1.6 + Math.sin(this.time * 1.3) * 0.2
  }

  destroy() {
    this.group.traverse(child => { if (child.isMesh) child.geometry.dispose() })
    this.materials.forEach(material => material.dispose())
    this.group.removeFromParent()
  }
}
