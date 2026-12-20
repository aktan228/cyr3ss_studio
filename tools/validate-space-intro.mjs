import assert from 'node:assert/strict'
import * as THREE from 'three'
import {
  flightPose, FLIGHT_DURATION, LANDING_START, LANDING_LEVEL_START, RINGED_PLANET_VIEW_TIME,
} from '../src/Experience/World/FlightPath.js'
import EclipseIntro from '../src/Experience/World/EclipseIntro.js'

function events() {
  const listeners = new Map()
  return {
    listeners,
    addEventListener(key, value) {
      assert(!listeners.has(key), 'no accumulating listeners')
      listeners.set(key, value)
    },
    removeEventListener(key, value) {
      if (listeners.get(key) === value) listeners.delete(key)
    },
  }
}
const skip = { ...events(), hidden: true }
const brand = { focus() { document.activeElement = brand } }
globalThis.document = {
  ...events(), hidden: false, activeElement: null,
  body: { dataset: {}, classList: { add() {} } },
  getElementById(id) { return id === 'skip-intro' ? skip : brand },
}
globalThis.window = events()
const motion = { ...events(), matches: false }
globalThis.matchMedia = () => motion

function fixture(width = 1440, height = 900) {
  const camera = {
    instance: new THREE.PerspectiveCamera(45, width / height, .1, 600),
    homeQuaternion: new THREE.Quaternion().setFromEuler(new THREE.Euler(-.12, 2.15, 0, 'YXZ')),
    orbitQuaternion: new THREE.Quaternion(), focus: new THREE.Vector3(), angularVelocity: { x: 0, y: 0 },
    updateCameraTransform() {
      this.instance.position.set(0, 0, this.distance).applyQuaternion(this.orbitQuaternion)
      this.instance.quaternion.copy(this.orbitQuaternion)
    },
  }
  camera.orbitQuaternion.copy(camera.homeQuaternion)
  const world = {
    planetCore: { group: new THREE.Group(), framingRadius: 1.65, setReveal(v) { this.reveal = v } },
    stars: { points: new THREE.Points(), setReveal(v) { this.points.visible = v > 0 } },
    nebula: { setReveal(v) { this.reveal = v } },
    milkyWay: { group: new THREE.Group(), update() { this.group.visible = world.nebula.reveal > 0 } },
    passingStars: { group: { visible: false } },
    environment: { introLight: new THREE.DirectionalLight(0xb4d7ff, 0) },
  }
  const e = {
    camera, world, scene: new THREE.Scene(), sizes: { width, height, pixelRatio: 1 }, time: { delta: 16 },
    renderer: { instance: { setClearColor() {} } }, ready: false,
  }
  e.intro = new EclipseIntro(e)
  return e
}

assert(FLIGHT_DURATION >= 7 && FLIGHT_DURATION <= 8, 'compact opening sequence')
const position = new THREE.Vector3(), rotation = new THREE.Euler()
function sample(t) {
  const p = new THREE.Vector3()
  flightPose(t, 6, p, rotation)
  return p
}
const h = .0001
const velocity = t => sample(t + h).sub(sample(t - h)).multiplyScalar(.5 / h)
const acceleration = t => sample(t + h).add(sample(t - h)).addScaledVector(sample(t), -2).multiplyScalar(1 / h ** 2)
assert(velocity(2.6).length() > velocity(.5).length() * 1.5, 'accelerate into the fly-bys')
assert(velocity(LANDING_LEVEL_START).length() < velocity(4.3).length(), 'brake near HOME')
assert(velocity(FLIGHT_DURATION).length() < 1e-5, 'settle into a stationary HOME camera')
for (const t of [...Array.from({ length: 12 }, (_, i) => (i + 1) * .65), 5, LANDING_LEVEL_START, 7.15]) {
  assert(velocity(t - h).distanceTo(velocity(t + h)) < .1, 'continuous translation at joins')
  assert(acceleration(t - h).distanceTo(acceleration(t + h)) < .85, 'continuous acceleration at joins')
}

let fastestTurn = 0
for (const [width, height] of [[1440, 900], [390, 844], [320, 568], [844, 390], [820, 1180], [1024, 768], [3440, 1440], [320, 900]]) {
  const e = fixture(width, height), intro = e.intro, camera = e.camera.instance
  intro.start()
  assert(!skip.hidden && !e.world.planetCore.group.visible)
  const lastHeading = camera.quaternion.clone()
  let lastDepth = Infinity, lastHeight = Infinity, lastRange = Infinity, lastFov = 45
  const forward = new THREE.Vector3()
  for (let frame = 0; frame <= FLIGHT_DURATION * 120; frame++) {
    const time = frame / 120
    intro.apply(time)
    position.copy(intro.position)
    assert([...position.toArray(), ...camera.quaternion.toArray()].every(Number.isFinite))
    assert(position.z < lastDepth, 'travel forward at every sample')
    assert(camera.fov >= 45 && camera.fov < 48 && Math.abs(lastFov - camera.fov) * 120 < 3, 'controlled lens')
    assert(Math.abs(intro.rotation.z) < THREE.MathUtils.degToRad(4), 'subtle bank')
    const speed = THREE.MathUtils.radToDeg(lastHeading.angleTo(camera.quaternion)) * 120
    assert(speed < 61, 'no sudden direction changes in portrait, landscape or ultrawide')
    fastestTurn = Math.max(fastestTurn, speed)
    if (time >= LANDING_START) {
      assert(position.y <= lastHeight && position.length() < lastRange, 'descend and keep closing in')
      if (time >= LANDING_LEVEL_START) {
        forward.set(0, 0, -1).applyQuaternion(camera.quaternion)
        assert(forward.angleTo(camera.position.clone().negate()) < 1e-7, 'C3 centered during leveling')
      }
      lastHeight = position.y
      lastRange = position.length()
    }
    lastDepth = position.z
    lastHeading.copy(camera.quaternion)
    lastFov = camera.fov
  }

  const finalPosition = camera.position.clone(), finalOrientation = camera.quaternion.clone()
  const planet = e.world.planetCore
  intro.apply(RINGED_PLANET_VIEW_TIME)
  assert(!planet.group.visible, 'C3 stays hidden during the belt pass')
  intro.apply(LANDING_START)
  assert.equal(planet.reveal, 1, 'C3 fully lit at the start of the descent')
  const clip = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
  const frustum = new THREE.Frustum().setFromProjectionMatrix(clip)
  const c3 = new THREE.Sphere(new THREE.Vector3(), planet.framingRadius)
  assert(!frustum.intersectsSphere(c3) && c3.center.clone().project(camera).y < -1, 'no pop at the lower edge')
  intro.apply((LANDING_START + LANDING_LEVEL_START) / 2)
  frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
  assert(frustum.intersectsSphere(c3), 'C3 enters during descent')

  for (let frame = 0; frame <= Math.ceil(FLIGHT_DURATION / .016); frame++) intro.update()
  assert(e.ready && intro.done && !intro.active && skip.hidden)
  assert.equal(planet.reveal, 1)
  assert.equal(camera.fov, 45)
  assert(camera.position.distanceTo(finalPosition) < 1e-9)
  assert(camera.quaternion.angleTo(finalOrientation) < 1e-7, 'no rotation jump at HOME')
  assert(camera.position.distanceTo(new THREE.Vector3(0, 0, e.camera.distance).applyQuaternion(e.camera.homeQuaternion)) < 1e-9)
  for (const shell of [e.world.stars.points, e.world.milkyWay.group]) {
    assert.equal(shell.position.length(), 0)
    assert.deepEqual(shell.scale.toArray(), [1, 1, 1], 'original sky restored')
  }
  assert.equal(e.scene.children.length, 0)
  assert.equal(intro.scenery.resources.size, 0, 'GPU resources disposed')
  intro.finish()
  for (const target of [window, document, motion, skip]) assert.equal(target.listeners.size, 0)
}

const bg = fixture()
bg.intro.start()
document.hidden = true
document.listeners.get('visibilitychange')()
bg.intro.hiddenAt -= 2000
bg.intro.update()
assert.equal(bg.intro.elapsed, 0, 'no background draws')
document.hidden = false
document.listeners.get('visibilitychange')()
assert(bg.intro.elapsed >= 2, 'account for suspended time on resume')
bg.intro.finish()

const e = fixture()
e.intro.start()
for (let i = 0; i < 300; i++) e.intro.update()
e.camera.instance.aspect = .46
e.sizes.width = 390
e.intro.fitCamera()
assert(Math.abs(e.intro.elapsed - 4.8) < 1e-9)
const resizedDistance = e.camera.distance
e.sizes.width = 1024
assert.equal(e.intro.homeDistance(), resizedDistance, 'framing depends on aspect, not width breakpoints')
let exposure = 0
e.canvas = { animate(frames, timing) {
  assert(frames[0].opacity < 1 && frames[1].opacity === 1 && timing.duration < 300)
  exposure++
} }
window.listeners.get('keydown')({ key: 'Escape' })
assert.equal(exposure, 1)
e.intro.onSkip()
assert.equal(exposure, 1, 'Skipping is idempotent')
assert(e.ready)

motion.matches = true
const reduced = fixture()
reduced.intro.start()
assert(reduced.ready && reduced.intro.done && skip.hidden)
assert(reduced.world.planetCore.group.visible && reduced.world.planetCore.reveal === 1)
motion.matches = false

const warmup = fixture(), world = warmup.world, frames = []
world.planetCore.burst = { faceView() {} }
world.planetCore.setFracture = p => { world.planetCore.fractureProgress = p }
warmup.postProcessing = { update() {
  assert(world.milkyWay.group.visible && world.stars.points.visible)
  frames.push([world.planetCore.fractureProgress, world.planetCore.group.visible, warmup.intro.scenery.root.visible])
} }
const milestones = []
await warmup.intro.prepareHomeFrame(fraction => milestones.push([fraction, frames.length]))
assert.deepEqual(milestones, [[.25, 1], [.5, 2], [.8, 3]])
assert.deepEqual(frames, [[.445, true, false], [1, true, false], [0, true, false], [0, false, true]],
  'warm impact, separated glyphs, HOME, and the real opening frame exactly once')
assert(!world.passingStars.group.visible && !warmup.intro.active && !warmup.ready)
const openingPosition = warmup.camera.instance.position.clone()
warmup.intro.start()
assert(warmup.camera.instance.position.distanceTo(openingPosition) < 1e-9)
document.activeElement = skip
skip.listeners.get('click')()
assert(warmup.ready && skip.hidden && document.activeElement === brand)

const cancelled = fixture()
cancelled.postProcessing = { update() {} }
const loading = cancelled.intro.prepareHomeFrame()
cancelled.intro.destroy()
await loading
assert(!cancelled.ready && cancelled.intro.scenery.resources.size === 0)

console.log(`Flight: 8 layouts, C2 joins, peak ${fastestTurn.toFixed(2)} deg/s, hidden resume, resize, skip, motion, warm-up and disposal passed.`)

