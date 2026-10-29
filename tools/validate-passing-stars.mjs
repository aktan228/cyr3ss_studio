import assert from 'node:assert/strict'
import * as THREE from 'three'
import PassingStars from '../src/Experience/World/PassingStars.js'

globalThis.document = { hidden: false }
globalThis.matchMedia = () => ({ matches: false })
const camera = new THREE.PerspectiveCamera(45, 1.5, 0.1, 600)
camera.position.set(0, 0, 6)
const experience = {
  scene: new THREE.Scene(), sizes: { width: 1280, pixelRatio: 1.5 },
  camera: { instance: camera }, time: { delta: 20 }, ready: true,
  intro: { active: false }, navigation: { progress: 0, targetProgress: 0 },
}
const effect = new PassingStars(experience)
effect.nextSpawn = 1000
effect.spawn(() => 0.5)
const star = effect.stars[0]
const origin = star.origin.clone(), velocity = star.velocity.clone()
const initialBuffer = effect.geometry.attributes.position.array
effect.update()
const before = new THREE.Vector3().fromBufferAttribute(effect.headGeometry.attributes.position, 0)
camera.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2)
camera.position.set(3, 2, -20)
experience.navigation.progress = 0.8
experience.navigation.targetProgress = 0.8
effect.update()
const after = new THREE.Vector3().fromBufferAttribute(effect.headGeometry.attributes.position, 0)
assert.equal(star.origin.distanceTo(origin), 0, 'turning and travelling never reanchor a star')
assert.equal(star.velocity.distanceTo(velocity), 0, 'turning never steers the star')
assert.ok(after.clone().sub(before).distanceTo(velocity.clone().multiplyScalar(0.02)) < 1e-4)
assert.equal(effect.group.visible, true, 'stars remain active away from HOME')
const age = star.age
document.hidden = true
effect.update()
assert.equal(star.age, age, 'hidden tabs pause star clocks')
document.hidden = false
for (let frame = 0; frame < 400; frame++) effect.update()
assert.equal(star.active, false, 'stars have a bounded life beyond their original viewport')
assert.equal(effect.headGeometry.attributes.aOpacity.getX(0), 0, 'expired stars are fully invisible')
assert.equal(effect.geometry.attributes.position.array, initialBuffer)
assert.ok([...initialBuffer].every(Number.isFinite))
effect.motion.matches = true
effect.update()
assert.equal(effect.group.visible, false)
assert.ok(effect.stars.every(item => !item.active))
effect.motion.matches = false
experience.navigation.progress = 1
effect.nextSpawn = 0
effect.update()
assert.ok(effect.stars.some(item => item.active), 'stars spawn in SOCIALS too')
effect.destroy()
assert.equal(experience.scene.children.length, 0)
console.log('PASS: world-space star velocity under camera rotation/travel, every section, lifetime, buffer reuse, hidden tabs, reduced motion, disposal')
