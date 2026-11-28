import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
const root = path.resolve(process.argv[2] || path.join(import.meta.dirname, '..'))
const load = file => import(pathToFileURL(path.join(root, file)).href)
const THREE = await load('node_modules/three/build/three.module.js')
const { default: CrackingShell, crackingPhases } = await load('src/Experience/World/CrackingShell.js')
const { default: PlanetBurst, burstPose } = await load('src/Experience/World/PlanetBurst.js')
const { WAVE_ANGLE } = await load('src/Experience/World/PlanetFissure.js')

assert.equal(burstPose(0.29).flash, 0, 'cracks precede the flash')
assert(burstPose(0.445).flash > 0.9, 'core peaks while the fractures are open')
assert(burstPose(0.60).shock > 0.9 && burstPose(0.60).flash === 0, 'shock front outlives the flash')
for (const mobile of [false, true]) {
  const burst = new PlanetBurst(1.65, mobile)
  burst.setProgress(0.56, false)
  const phase = burst.points.material.uniforms.uProgress.value
  assert(burst.group.visible && burst.wave.visible && burst.core.visible && burst.points.visible)
  assert.equal(burst.points.geometry.attributes.position.count, mobile ? 280 : 540)
  const diagonal = new THREE.Vector3(Math.cos(WAVE_ANGLE), Math.sin(WAVE_ANGLE), 0)
  const directions = burst.points.geometry.attributes.position
  for (let i = 0; i < directions.count; i++) {
    const direction = new THREE.Vector3().fromBufferAttribute(directions, i)
    assert(direction.dot(diagonal) * (i % 2 ? -1 : 1) > 0.69, 'ejecta follow both ends of the diagonal')
  }
  assert(burst.rubble.visible)
  const rockPose = burst.rubble.instanceMatrix.array.slice()
  burst.setProgress(0.72, false)
  burst.setProgress(1, false)
  assert(!burst.group.visible, 'all temporary effects clear before the first asteroid')
  burst.setProgress(0.56, false)
  assert.equal(burst.points.material.uniforms.uProgress.value, phase, 'rewinding retraces the ejecta')
  assert.deepEqual(burst.rubble.instanceMatrix.array, rockPose, 'rewinding restores the rock transforms')
  burst.setProgress(0.56, true)
  assert(!burst.group.visible, 'reduced motion skips the flash and ejecta')
  burst.dispose()
}

for (const suffix of ['', '-mobile']) {
  const name = `planet-cracking-shell${suffix}`
  const meta = JSON.parse(fs.readFileSync(path.join(root, `public/models/${name}.json`)))
  assert.equal(meta.shards, 30)
  assert.ok(meta.closedManifold && meta.minVolume > 0)
  assert.ok(meta.asteroidVolumes.length === 30 && meta.asteroidVolumes.every(v => v > 0))
  assert.ok(Math.max(...meta.asteroidVolumes) / Math.min(...meta.asteroidVolumes) > 4, 'Fragments need visibly different volumes')
  assert.ok(Math.max(...meta.parts.map(p => p.surfaceTriangles)) / Math.min(...meta.parts.map(p => p.surfaceTriangles)) > 2, 'Surface patches must have varied sizes')
  const bytes = fs.readFileSync(path.join(root, `public/models/${name}.glb`))
  const size = bytes.readUInt32LE(12), gltf = JSON.parse(bytes.toString('utf8', 20, 20 + size))
  const attribute = index => {
    const a = gltf.accessors[index], v = gltf.bufferViews[a.bufferView]
    const offset = 28 + size + (v.byteOffset || 0) + (a.byteOffset || 0)
    assert.equal(a.componentType, 5126)
    const result = new Float32Array(a.count * 3)
    for (let i = 0; i < a.count; i++) for (let k = 0; k < 3; k++) result[i*3+k] = bytes.readFloatLE(offset + i*(v.byteStride || 12) + k*4)
    return new THREE.BufferAttribute(result, 3)
  }
  const asset = new THREE.Group(), ids = new Set()
  assert.equal(gltf.meshes[0].primitives.length, 2, 'Thirty pieces share two draw calls')
  for (const primitive of gltf.meshes[0].primitives) {
    const geometry = new THREE.BufferGeometry()
    for (const [key, value] of Object.entries(primitive.attributes)) {
      if (key === 'POSITION' || key.startsWith('_')) geometry.setAttribute(key === 'POSITION' ? 'position' : key.toLowerCase(), attribute(value))
    }
    const params = geometry.getAttribute('_fracture_params')
    for (let i = 0; i < params.count; i++) ids.add(Math.round(params.getZ(i)))
    const material = new THREE.MeshStandardMaterial()
    material.name = gltf.materials[primitive.material].name
    asset.add(new THREE.Mesh(geometry, material))
  }
  assert.equal(ids.size, 30)
  const shell = new CrackingShell(asset, new THREE.MeshStandardMaterial())
  for (let i = 0; i <= 1000; i++) {
    const p = i / 1000, phases = crackingPhases(p)
    if (p <= 0.42) assert.equal(phases.release, 0, 'No flight or spin until fissures have fully opened')
    if (phases.release > 0) assert.equal(phases.crack, 1)
    shell.setProgress(p)
    assert.equal(asset.visible, p > 0 && p < 0.46)
    assert.ok(Number.isFinite(shell.uniforms.uCrack.value + shell.uniforms.uRelease.value))
  }
  for (const p of [0, 0.1, 0.4, 0.55, 0.7, 1]) {
    shell.setProgress(p)
    const state = [shell.uniforms.uCrack.value, shell.uniforms.uRelease.value, asset.visible]
    shell.setProgress(1); shell.setProgress(p)
    assert.deepEqual([shell.uniforms.uCrack.value, shell.uniforms.uRelease.value, asset.visible], state, 'Reversal reconstructs the same pose')
  }
  for (const material of shell.materials) {
    const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader }
    material.onBeforeCompile(shader)
    assert.equal(shader.uniforms.uCrack, shell.uniforms.uCrack)
    assert.equal(shader.uniforms.uRelease, shell.uniforms.uRelease)
    assert.ok(shader.vertexShader.includes('crackingRotate(rockPosition - fractureCenter)'))
    assert.equal(shader.fragmentShader.includes('float blueHeat'), material === shell.materials[1], 'Only the exposed stone gets procedural blue heat')
  }
  asset.traverse(mesh => { if (mesh.isMesh) mesh.geometry.dispose() })
  shell.materials.forEach(material => material.dispose())
  console.log(JSON.stringify({ asset: name, bytes: bytes.length, closedPieces: ids.size, crackBeforeRelease: true, reversible: true }))
}
