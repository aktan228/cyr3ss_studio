import assert from 'node:assert/strict'
import * as THREE from 'three'
import FlightScenery from '../src/Experience/World/FlightScenery.js'
import AsteroidFlybys from '../src/Experience/World/AsteroidFlybys.js'
import Time from '../src/Experience/Utils/Time.js'
import PostProcessing from '../src/Experience/PostProcessing.js'

globalThis.document = Object.assign(new EventTarget(), { hidden: false })
const frames = new Map()
let id = 0
globalThis.window = {
  requestAnimationFrame(fn) { frames.set(++id, fn); return id },
  cancelAnimationFrame(key) { frames.delete(key) }
}
const clock = new Time()
function visibility(hidden, count) {
  document.hidden = hidden
  document.dispatchEvent(new Event('visibilitychange'))
  assert.equal(frames.size, count)
}
visibility(false, 1)
clock.suspend(true)
visibility(true, 0)
visibility(false, 0)
visibility(true, 0)
clock.suspend(false)
visibility(false, 1)
clock.on('tick', () => clock.destroy())
const fn = frames.get(id)
frames.delete(id)
fn()
visibility(false, 0)

const fx = Object.assign(Object.create(PostProcessing.prototype), {
  level: 0, recoveryWindows: 6, windowsSinceUpgrade: Infinity,
  experience: {
    ready: true, time: {}, navigation: { progress: 0 }, camera: {},
    world: { instagram: {}, planetCore: { setQuality() {} } }
  },
  sizes: { width: 800, height: 600, scaledRatio() { return this.renderScale }, pixelRatio: 1 },
  renderer: { setPixelRatio() {} }, instance: { setPixelRatio() {} },
  bloomPass: { setSize() {} }
})
fx.resetSamples()
function sample(windows, stalls) {
  for (let i = 0; i < 90 * windows; i++) {
    fx.experience.time.delta = i % 90 < stalls ? 34 : 10
    fx.adaptQuality()
  }
}
for (const condition of [{ portal: { active: true } }, { progress: .44 }, { touch: {} }]) {
  fx.experience.navigation = { progress: 0, ...condition }
  sample(3, 30)
  assert.equal(fx.level, 0)
  fx.resetSamples()
}
fx.experience.navigation = { progress: 0 }
sample(3, 1)
assert.equal(fx.level, 0)
fx.experience.navigation.transitioning = true
sample(3, 15)
assert.equal(fx.level, 0)
fx.experience.navigation.transitioning = false
sample(1, 15)
assert.equal(fx.level, 0)
fx.experience.time.delta = 10
fx.adaptQuality()
assert.equal(fx.level, 1)
sample(2, 15)
assert.equal(fx.sizes.pixelRatio, .8)
sample(5, 0)
assert.equal(fx.level, 2)
sample(1, 0)
assert.equal(fx.sizes.pixelRatio, 1)
sample(2, 90)
assert.equal(fx.recoveryWindows, 12)
sample(24, 0)
assert.equal(fx.level, 0)
assert.equal(fx.bloomScale, 1)

// The intro may release its own materials, never the buffers used by HOME.
const home = Object.assign(Object.create(AsteroidFlybys.prototype), {
  resources: new Set(), rocks: [], root: new THREE.Group()
})
const source = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ map: new THREE.Texture() }))
home.install(source.clone(), 'shared')
const intro = Object.assign(Object.create(FlightScenery.prototype), {
  resources: new Set(), root: new THREE.Group(), experience: { world: { asteroidFlybys: home } },
  createBeltPlanet() {}, layout() {}, aspect() { return 1 }
})
let releases = 0
for (const item of [source.geometry, source.material.map]) item.addEventListener('dispose', () => releases++)
intro.installAssets([source, source, source], {}, false)
assert.equal(intro.rocks[0].geometry, source.geometry)
assert.equal(intro.rocks[0].material.map, source.material.map)
assert.notEqual(intro.rocks[0].material, source.material)
intro.disposeResources()
assert.equal(releases, 0)
home.destroy()
assert.equal(releases, 2)
const late = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial())
late.geometry.addEventListener('dispose', () => releases++)
home.install(late, 'late')
assert.equal(releases, 3)
assert.equal(home.rocks.length, 0)

console.log('PASS: clock, quality adaptation, shared asteroid assets and disposal')
