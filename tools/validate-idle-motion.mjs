import path from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const root = path.resolve(process.argv[2] || path.join(import.meta.dirname, '..'))
const load = file => import(pathToFileURL(path.join(root, file)).href)
const THREE = await load('node_modules/three/build/three.module.js')
const { default: Core } = await load('src/Experience/World/PlanetCore.js')
const { createFractureUniforms, applyFractureMotion } = await load('src/Experience/World/FractureMotion.js')
globalThis.document = { hidden: false }
const core = {
  body: new THREE.Mesh(), crackingAsset: new THREE.Group(), fractureAsset: { visible: false },
  motionPreference: { matches: false }, fractureProgress: 0,
  experience: { ready: true, intro: { active: false }, time: { delta: 16 } },
  fractureUniforms: createFractureUniforms(),
}
for (let i = 0; i < 100; i++) Core.prototype.update.call(core)
assert.ok(core.body.rotation.y > 0)
assert.deepEqual(core.crackingAsset.rotation.toArray(), core.body.rotation.toArray(), 'The shell and rotating planet must match')
const angle = core.body.rotation.y
core.fractureProgress = 0.4
for (let i = 0; i < 100; i++) Core.prototype.update.call(core)
assert.equal(core.body.rotation.y, angle, 'Planet rotation freezes during cracking')
assert.equal(core.fractureUniforms.uIdleTime.value, 0)
core.fractureProgress = 1; core.fractureAsset.visible = true
for (let i = 0; i < 100; i++) Core.prototype.update.call(core)
const time = core.fractureUniforms.uIdleTime.value
assert.ok(time > 1)
document.hidden = true; Core.prototype.update.call(core)
assert.equal(core.fractureUniforms.uIdleTime.value, time)
document.hidden = false; core.motionPreference.matches = true; Core.prototype.update.call(core)
assert.equal(core.fractureUniforms.uIdleTime.value, time)
core.motionPreference.matches = false; core.experience.time.delta = 10000; Core.prototype.update.call(core)
assert.ok(core.fractureUniforms.uIdleTime.value - time <= 0.064001, 'A delayed frame must not cause a jump')
// Route targets remain in model coordinates, independent of the planet spin.
core.model = new THREE.Group(); core.model.position.set(2, 1, -3)
core.model.add(core.body)
core.shardCenters = [new THREE.Vector3(0.3,0,0),new THREE.Vector3(0,0.3,0),new THREE.Vector3(0,0,0.3)]
const worldTargets = [new THREE.Vector3(0,0,-30), new THREE.Vector3(18,0,-40),new THREE.Vector3(0,0,-60)]
Core.prototype.setShardTargets.call(core, worldTargets)
const before = core.fractureUniforms.uShardTargets.value.map(v => v.clone())
core.body.rotation.y += 1.1
Core.prototype.setShardTargets.call(core, worldTargets)
before.forEach((v,i) => assert.ok(v.distanceTo(core.fractureUniforms.uShardTargets.value[i]) < 1e-8))
const material = new THREE.MeshStandardMaterial()
applyFractureMotion(material, core.fractureUniforms)
const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader }
material.onBeforeCompile(shader)
assert.equal(shader.uniforms.uIdleTime, core.fractureUniforms.uIdleTime)
assert.ok(shader.vertexShader.includes('transformed += idleOffset * uArrange'))
console.log('Planet spin, matching fracture orientation, asteroid idle clock, route coordinates, hidden-tab pause and reduced motion passed.')
