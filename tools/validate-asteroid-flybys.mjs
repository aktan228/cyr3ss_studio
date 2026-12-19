import assert from 'node:assert/strict'
import * as THREE from 'three'
import AsteroidFlybys, { ASTEROID_INTERVAL, ASTEROID_CROSSING, ASTEROID_LIFETIME } from '../src/Experience/World/AsteroidFlybys.js'

globalThis.document = { hidden: false }
for (const aspect of [1440 / 900, 390 / 844, 320 / 568, 844 / 390]) {
  const view = new THREE.PerspectiveCamera(45, aspect, 0.1, 600)
  view.position.set(0, 0, 6)
  view.updateMatrixWorld()
  const e = { ready: true, intro: { active: false }, navigation: { progress: 0, targetProgress: 0 },
    camera: { instance: view, focus: new THREE.Vector3() }, world: { planetCore: { bodyRadius: 1.65 } }, time: { delta: 20 } }
  const effect = Object.assign(Object.create(AsteroidFlybys.prototype), {
    experience: e, root: new THREE.Group(), motion: { matches: false }, rocks: [], resources: new Set(),
    clock: 0, nextSpawn: 0.8, sequence: 0,
  })
  const source = new THREE.Mesh(new THREE.IcosahedronGeometry(2, 1), new THREE.MeshStandardMaterial())
  for (const name of ['1a', '1e', '2a']) effect.install(source.clone(), name)
  assert.equal(effect.rocks.length, 6)
  const launches = []
  for (let i = 0; i < 1800; i++) {
    const before = effect.sequence
    effect.update()
    if (effect.sequence !== before) launches.push(effect.clock)
    assert.ok(effect.rocks.filter(rock => rock.visible).length <= 6, 'fixed bounded pool')
    for (const rock of effect.rocks.filter(rock => rock.visible)) {
      assert.ok(rock.position.toArray().every(Number.isFinite))
      assert.ok(rock.quaternion.toArray().every(Number.isFinite))
      assert.ok([...rock.userData.materials].every(material => material !== source.material), 'independent fade materials')
      const f = rock.userData.flight
      if (Math.abs(f.age - ASTEROID_CROSSING / 2) < 0.02) {
        const projected = rock.position.clone().project(view)
        assert.ok(Math.abs(projected.x) < 0.1 && Math.abs(projected.y) < 1, 'slow crossing stays in view')
      }
    }
  }
  assert.ok(launches.length >= 8, 'more frequent than one ship every 11 seconds')
  assert.ok(Math.abs(launches[1] - launches[0] - ASTEROID_INTERVAL) < 0.03)
  assert.ok(ASTEROID_CROSSING > 2.4 * 5, 'crossing remains slower than the former ships')
  const tumbling = effect.rocks.find(rock => rock.visible && rock.userData.flight.age > 2 && rock.userData.flight.age < 8)
  const orientation = tumbling.quaternion.clone()
  for (let i = 0; i < 50; i++) effect.update()
  assert.ok(orientation.angleTo(tumbling.quaternion) > 0.4, 'visible tumble changes orientation by over 23 degrees per second')
  const active = effect.rocks.find(rock => rock.visible)
  const { crossingRate, velocity } = active.userData.flight
  assert.ok(crossingRate >= .895 && crossingRate <= 1.105)
  const before = active.position.clone(), worldSpeed = velocity.clone().multiplyScalar(crossingRate)
  view.position.set(7, 4, 2)
  view.lookAt(0, 0, 0)
  effect.update()
  assert.ok(active.position.distanceTo(before.addScaledVector(worldSpeed, 0.02)) < 1e-8, 'orbit never redirects the world trajectory')
  const clock = effect.clock
  document.hidden = true
  effect.update()
  assert.equal(effect.clock, clock)
  document.hidden = false
  e.contactPanel = { isOpen: true }
  effect.update()
  assert.equal(effect.clock, clock, 'pause behind contact modal')
  e.contactPanel.isOpen = false
  e.navigation.targetProgress = 0.01
  effect.update()
  assert.ok(effect.rocks.every(rock => !rock.visible), 'cancel on departure')
  e.navigation.targetProgress = 0
  effect.motion.matches = true
  for (let i = 0; i < 60; i++) effect.update()
  assert.ok(effect.rocks.every(rock => !rock.visible), 'reduced motion')
  effect.motion.matches = false
  effect.nextSpawn = Infinity
  effect.spawn()
  for (let i = 0; i < (ASTEROID_LIFETIME / .895 + .02) / .02; i++) effect.update()
  assert.ok(effect.rocks.every(rock => !rock.visible), 'lifetime expires')
  const resources = [...effect.resources]
  let disposed = 0
  resources.forEach(resource => resource.addEventListener('dispose', () => disposed++))
  effect.destroy()
  assert.equal(disposed, resources.length, 'dispose geometry, materials and maps once')
}
console.log('Asteroid flybys: cadence, slow motion, 4 viewports, orbit independence, pause, reduced motion and disposal passed')
