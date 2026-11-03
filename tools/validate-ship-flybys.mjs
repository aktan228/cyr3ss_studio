import assert from 'node:assert/strict'
import * as THREE from 'three'
import ShipFlybys, { FLYBY_INTERVAL, FLIGHT_DURATION, SHIP_LIFETIME, TRAIL_LIFETIME, flightPoint } from '../src/Experience/World/ShipFlybys.js'

globalThis.document = { hidden: false }
const camera = new THREE.PerspectiveCamera(45, 1440 / 900, 0.1, 600)
camera.position.set(0, 0, 6)
camera.updateMatrixWorld()
const experience = {
  ready: true, intro: { active: false },
  navigation: { progress: 0, targetProgress: 0 },
  camera: { instance: camera }, world: { planetCore: { bodyRadius: 1.65 } }, time: { delta: 20 },
}
const effect = Object.assign(Object.create(ShipFlybys.prototype), {
  experience, root: new THREE.Group(), motion: { matches: false }, ships: [new THREE.Group(), new THREE.Group()],
  elapsed: 0, nextFlight: 2.2, nextShip: 0, active: null, destroyed: false,
  point: new THREE.Vector3(), tangent: new THREE.Vector3(), previous: new THREE.Vector3(), bank: new THREE.Quaternion(),
})
effect.ships.forEach(ship => { ship.visible = false; effect.root.add(ship) })
effect.createTrail()
const initialBuffer = effect.trail.geometry.attributes.position.array
const starts = []
for (let frame = 0; frame < 1600; frame++) {
  const previous = effect.active
  effect.update()
  if (!previous && effect.active) starts.push({ time: effect.elapsed, index: effect.active.index })
  if (effect.active) {
    assert.ok([...effect.trail.geometry.attributes.position.array].every(Number.isFinite))
    assert.ok([...effect.trail.geometry.attributes.wakeAlpha.array].every(alpha => alpha >= 0 && alpha <= 1))
    assert.ok(effect.ships[effect.active.index].quaternion.toArray().every(Number.isFinite))
  }
}
assert.deepEqual(starts.slice(0, 3).map(start => start.index), [0, 1, 0])
assert.equal(FLYBY_INTERVAL, 11, 'flights occur twice as rarely as the original 5.5s cadence')
assert.equal(FLIGHT_DURATION, 3.6 / 1.5, 'crossing is 1.5x faster')
assert.ok(Math.abs(starts[1].time - starts[0].time - FLYBY_INTERVAL) < 0.025)
for (const direction of [1, -1]) {
  const start = flightPoint(0, direction, 3)
  const end = flightPoint(1, direction, 3)
  const axis = end.clone().sub(start)
  for (const t of [0.1, 0.3, 0.5, 0.8]) {
    const offset = flightPoint(t, direction, 3).sub(start)
    assert.ok(offset.cross(axis).length() < 1e-10, 'ship and wake follow a straight 3D line')
  }
  assert.ok(flightPoint(0.5, direction, 3).y * direction > 0, 'separate lanes above and below C3')
}
assert.equal(effect.trail.geometry.attributes.position.array, initialBuffer, 'reuse the wake GPU buffer')
const elapsed = effect.elapsed
document.hidden = true
effect.update()
assert.equal(effect.elapsed, elapsed, 'hidden tabs pause clocks')
document.hidden = false
experience.navigation.targetProgress = 0.01
effect.update()
assert.equal(effect.root.visible, false, 'hide on the first navigation input')
assert.equal(effect.active, null)
assert.ok(effect.ships.every(ship => !ship.visible))
experience.navigation.targetProgress = 0
effect.motion.matches = true
for (let i = 0; i < 400; i++) effect.update()
assert.equal(effect.active, null, 'reduced motion suppresses decorative flights')
effect.motion.matches = false
for (const [width, height] of [[1440, 900], [390, 844], [320, 568], [844, 390]]) {
  camera.aspect = width / height
  camera.updateProjectionMatrix()
  effect.active = { index: 0, start: 0 }
  effect.elapsed = FLIGHT_DURATION * 0.5
  effect.update()
  const ship = effect.ships[0]
  const projected = ship.getWorldPosition(new THREE.Vector3()).project(camera)
  assert.ok(Math.abs(projected.x) < 1 && Math.abs(projected.y) < 1, `midflight in frame at ${width}x${height}`)
  effect.elapsed = SHIP_LIFETIME + TRAIL_LIFETIME + 0.1
  effect.update()
  assert.equal(effect.root.visible, false, 'wake expires fully')
}
effect.reset()
effect.elapsed = 2.3
effect.update()
const basis = effect.root.quaternion.clone(), origin = effect.root.position.clone()
const span = effect.active.frame.span
const startPosition = effect.ships[effect.active.index].position.clone()
camera.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), 1.2)
camera.position.set(5, 1, 2)
effect.update()
assert.ok(effect.root.quaternion.angleTo(basis) < 1e-7, 'orbit cannot rotate an active flight')
assert.equal(effect.root.position.distanceTo(origin), 0, 'orbit cannot drag its world origin')
assert.ok(Math.abs(Math.abs(effect.ships[effect.active.index].position.x - startPosition.x) - 2 * span * 0.02 / FLIGHT_DURATION) < 1e-8)
effect.elapsed = effect.active.start + FLIGHT_DURATION + 0.5
effect.update()
assert.equal(effect.ships[effect.active.index].visible, true, 'ship continues beyond the original viewport for camera tracking')
const model = new THREE.Mesh(new THREE.BoxGeometry(1, 0.5, 2), new THREE.MeshStandardMaterial())
const prepared = effect.prepareShip(model, { file: 'test', color: 0xff0000, accent: 0xffff00 })
assert.equal(prepared.scale.x, 0.5, 'ship and engine scale are halved together')
const modelSize = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3())
assert.ok(Math.abs(Math.max(modelSize.x, modelSize.y, modelSize.z) - 0.35) < 1e-6)
effect.disposeModel(prepared)

// Imported cockpits must not trigger a full-scene transmission pass. Keep
// double-sided miniature hulls and fading, but submit each surface only once.
const cockpit = new THREE.MeshPhysicalMaterial({ name: 'Glass', transmission: 1, side: THREE.DoubleSide, opacity: 0.25 })
const hull = new THREE.MeshStandardMaterial({ name: 'base-metal', side: THREE.DoubleSide })
const glassGeometry = new THREE.BoxGeometry(1, 0.5, 2)
const texturedHull = new THREE.Texture()
hull.map = texturedHull
const imported = new THREE.Group()
imported.add(new THREE.Mesh(glassGeometry, [cockpit, hull]))
const lightweight = effect.prepareShip(imported, { file: 'performance-test', color: 0xff0000, accent: 0xffff00 })
assert.equal(cockpit.transmission, 0, 'miniature glass cannot request a full-scene refraction render')
assert.equal(hull.map, texturedHull, 'retain the original texture detail')
assert.equal(hull.side, THREE.DoubleSide, 'retain visibility from either side while tracking the ship')
for (const material of lightweight.userData.paint) {
  assert.equal(material.forceSinglePass, true, 'no separate front/back draws during the flight or fade')
  assert.equal(material.transparent, true, 'keep the final flight fade')
}
assert.equal(cockpit.userData.flybyOpacity, 0.25, 'preserve the imported window alpha')
const oldShip = effect.ships[effect.active.index]
effect.ships[effect.active.index] = lightweight
effect.root.add(lightweight)
effect.elapsed = effect.active.start + SHIP_LIFETIME - 0.4
effect.update()
assert.ok(cockpit.opacity > 0 && cockpit.opacity < 0.25, 'glass still fades smoothly')
assert.ok(hull.opacity > 0 && hull.opacity < 1, 'hull still fades smoothly')
effect.ships[effect.active.index] = oldShip
effect.disposeModel(lightweight)
lightweight.removeFromParent()
effect.destroy()
assert.equal(effect.destroyed, true)
console.log('PASS: half-size ships, 1.5x speed, world-space camera tracking, offscreen continuation, 11s cadence, wake, navigation, reduced motion and disposal')
console.log('PASS: no miniature transmission pass, single-pass double-sided materials, original textures and smooth opacity fade')

