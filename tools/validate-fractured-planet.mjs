import { createFracturedPlanet } from '../src/Experience/World/FracturedPlanet.js'
import assert from 'node:assert/strict'
for (const compact of [false, true]) {
  const start = performance.now()
  const shell = createFracturedPlanet({ compact })
  let triangles = 0, meshes = 0
  assert.equal(shell.pieces.length, 3)
  shell.group.updateMatrixWorld(true)
  for (const piece of shell.pieces) {
    piece.traverse(mesh => {
      if (!mesh.isMesh) return
      meshes++
      const geo = mesh.geometry
      triangles += (geo.index?.count ?? geo.attributes.position.count) / 3 * (mesh.count ?? 1)
      for (const a of [geo.attributes.position, geo.attributes.normal]) {
        assert.ok(a.array.every(Number.isFinite), mesh.name + ' finite attributes')
      }
      const pos = geo.attributes.position, normal = geo.attributes.normal
      if (mesh.name === 'Continental_Crust') {
        let positive = 0, valid = 0
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i) + piece.position.x
          const y = pos.getY(i) + piece.position.y
          const z = pos.getZ(i) + piece.position.z
          const n2 = normal.getX(i)**2 + normal.getY(i)**2 + normal.getZ(i)**2
          if (n2 < 0.1) continue
          valid++
          if (x*normal.getX(i) + y*normal.getY(i) + z*normal.getZ(i) > 0) positive++
        }
        assert.ok(positive / valid > 0.99, 'outward crust normals')
      }
    })
  }
  assert.equal(meshes, 20, 'shell draw budget')
  assert.ok(triangles <= (compact ? 85000 : 250000), 'shell triangle budget')
  console.log(JSON.stringify({ compact, triangles, drawCalls:meshes, generationMs:Math.round(performance.now()-start) }))
  shell.group.traverse(o => {o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose()})
  shell.materials.forEach(m => m.dispose())
  shell.textures.forEach(t => t.dispose())
}
