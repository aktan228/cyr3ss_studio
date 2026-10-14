import * as THREE from 'three'

export function createPlanetLogo() {
  const group = new THREE.Group()
  group.name = 'CYR3S_3D_Badge'
  group.position.z = 1.62
  const backing = new THREE.MeshStandardMaterial({ color: 0x07101e, roughness: 0.3, metalness: 0.7 })
  const rim = new THREE.MeshStandardMaterial({ color: 0x0088ff, emissive: 0x0066ff, emissiveIntensity: 1.0, roughness: 0.25, metalness: 0.45 })
  const white = new THREE.MeshStandardMaterial({ color: 0xf6f8ff, emissive: 0x56617a, emissiveIntensity: 0.15, roughness: 0.26, metalness: 0.25 })
  const whiteSide = new THREE.MeshStandardMaterial({ color: 0x7e8ba2, roughness: 0.32, metalness: 0.6 })
  const blue = new THREE.MeshStandardMaterial({ color: 0x0088ff, emissive: 0x0066ff, emissiveIntensity: 0.35, roughness: 0.24, metalness: 0.35 })
  const blueSide = new THREE.MeshStandardMaterial({ color: 0x00346f, roughness: 0.32, metalness: 0.6 })
  const materials = [backing, rim, white, whiteSide, blue, blueSide]
  materials.forEach(material => {
    material.transparent = true
    material.userData.restEmission = material.emissiveIntensity
  })
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.53, 0.10, 96), backing)
  pedestal.name = 'Badge_Base'
  pedestal.rotation.x = Math.PI / 2
  group.add(pedestal)
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.548, 0.012, 12, 96), rim)
  ring.name = 'Blue_Rim'
  ring.position.z = 0.055
  group.add(ring)

  const c = new THREE.Shape()
  c.moveTo(0.025, 0.34)
  c.lineTo(-0.10, 0.34)
  c.bezierCurveTo(-0.32, 0.34, -0.46, 0.20, -0.46, 0)
  c.bezierCurveTo(-0.46, -0.20, -0.32, -0.34, -0.10, -0.34)
  c.lineTo(-0.055, -0.34)
  c.lineTo(0.065, -0.21)
  c.lineTo(-0.10, -0.21)
  c.bezierCurveTo(-0.24, -0.21, -0.32, -0.13, -0.32, 0)
  c.bezierCurveTo(-0.32, 0.13, -0.24, 0.21, -0.10, 0.21)
  c.lineTo(-0.095, 0.21)
  c.closePath()

  const three = new THREE.Shape()
  three.moveTo(0.085, 0.22)
  three.lineTo(0.29, 0.22)
  three.bezierCurveTo(0.48, 0.22, 0.50, 0.02, 0.385, -0.045)
  three.bezierCurveTo(0.52, -0.12, 0.46, -0.34, 0.29, -0.34)
  three.lineTo(0.005, -0.34)
  three.lineTo(0.12, -0.215)
  three.lineTo(0.28, -0.215)
  three.bezierCurveTo(0.38, -0.215, 0.38, -0.10, 0.28, -0.10)
  three.lineTo(0.125, -0.10)
  three.lineTo(0.075, -0.045)
  three.lineTo(0.125, 0.005)
  three.lineTo(0.28, 0.005)
  three.bezierCurveTo(0.38, 0.005, 0.38, 0.095, 0.28, 0.095)
  three.lineTo(-0.025, 0.095)
  three.closePath()

  const options = { depth: 0.15, steps: 1, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 3, curveSegments: 32 }
  for (const [name, shape, front, side] of [['C', c, white, whiteSide], ['3', three, blue, blueSide]]) {
    const mesh = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, options), [front, side])
    mesh.name = 'C3_' + name
    mesh.position.set(0.02, 0.04, 0.06)
    group.add(mesh)
  }
  return { group, materials }
}
