import assert from 'node:assert/strict'
import * as THREE from 'three'
import { createPlanetEngraving, applyPlanetEngraving, signedPolygonDistance } from '../src/Experience/World/PlanetEngraving.js'
import { logoContours } from '../src/Experience/World/HomeSign.js'
import { applyFractureMotion, createFractureUniforms } from '../src/Experience/World/FractureMotion.js'
import { applyPlanetFissure, createFissureUniforms } from '../src/Experience/World/PlanetFissure.js'

const [c, three] = logoContours()
assert.ok(signedPolygonDistance(-0.47, 0.025, c) < 0, 'C stroke is carved')
assert.ok(signedPolygonDistance(-0.15, 0, c) > 0, 'C counter remains rock')
assert.ok(signedPolygonDistance(0.25, -0.35, three) < 0, '3 lower stroke is carved')

const body = new THREE.Mesh(new THREE.SphereGeometry(0.66, 32, 24))
body.geometry.computeBoundingSphere()
body.scale.setScalar(2.5)
body.rotation.set(0.3, 1.1, -0.2)
body.position.set(1, 2, 3)
const home = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.12, 2.15, 0, 'YXZ'))
const engraving = createPlanetEngraving(body, home)
const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(home).multiplyScalar(0.66 * body.scale.x)
const projected = point => body.worldToLocal(point).applyMatrix4(engraving.uniforms.uEngravingFrame.value)
assert.ok(projected(body.position.clone().add(forward)).distanceTo(new THREE.Vector3(0, 0, 1)) < 1e-6)
assert.ok(projected(body.position.clone().sub(forward)).z < -0.99)
assert.ok(Math.abs(engraving.uniforms.uEngravingDepth.value - 0.66 * 2.5 * 0.068) < 1e-6)

const field = engraving.uniforms.uEngravingField.value
const { data, width, height } = field.image
let cavity = 0, deposits = 0
for (let i = 0; i < data.length; i += 4) {
  if (data[i] > 125) continue
  cavity++
  if (data[i + 1] > 30) deposits++
}
assert.equal(data.length, width * height * 4)
assert.ok(deposits > 0 && deposits < cavity * 0.09, 'Only isolated pockets of the cut contain glowing minerals')
assert.ok(engraving.uniforms.uEngravingReveal.value === 0)

const assembled = new THREE.MeshStandardMaterial()
const crust = new THREE.MeshStandardMaterial()
const remainder = new THREE.MeshStandardMaterial()
const structure = { value: 0.75 }
applyPlanetEngraving(assembled, engraving)
applyFractureMotion(crust, createFractureUniforms())
for (const material of [crust, remainder]) {
  applyPlanetEngraving(material, engraving, structure)
  applyPlanetFissure(material, createFissureUniforms(0.66, home))
}
for (const material of [assembled, crust, remainder]) {
  const shader = { ...THREE.ShaderLib.standard, uniforms: {} }
  material.onBeforeCompile(shader)
  assert.equal(shader.uniforms.uEngravingField, engraving.uniforms.uEngravingField)
  assert.ok(shader.vertexShader.includes('uEngravingFrame * vec4(position, 1.0)'))
  assert.ok(shader.fragmentShader.includes('engravingXY + ray * stepDepth'), 'View ray resolves recess and wall occlusion')
  assert.ok(shader.fragmentShader.includes('cut + lightRay * hit * t'), 'The cavity blocks directional light')
  if (material !== assembled) assert.equal(shader.uniforms.uEngravingStrength, structure)
  if (material === crust) assert.ok(shader.vertexShader.includes('transformed = shardOffset + '))
  material.dispose()
}
let disposed = false
field.addEventListener('dispose', () => { disposed = true })
engraving.dispose()
assert.ok(disposed, 'The shared field is released')
body.geometry.dispose()
body.material.dispose()
console.log('C3 silhouette, world depth, sparse mineral veins, fracture shader composition and resource disposal passed.')
