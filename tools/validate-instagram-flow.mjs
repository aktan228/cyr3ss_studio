import assert from 'node:assert/strict'
import * as THREE from 'three'
import InstagramHologram, { instagramFlowPulse } from '../src/Experience/World/InstagramHologram.js'

for(const time of [0,1,4.9,11,12,15.99,16,20.9]) assert.equal(instagramFlowPulse(time),0,'The original shape has a quiet interval')
for(const time of [7,8,9,23,24]) assert.equal(instagramFlowPulse(time),1,'Fluid episodes reach full strength')
for(let t=0;t<48;t+=.01) {
  const value=instagramFlowPulse(t)
  assert.ok(value>=0 && value<=1)
  assert.ok(Math.abs(instagramFlowPulse(t+.001)-value)<.001,'Fluid motion must fade continuously')
}

class Events {
  handlers = new Map()
  addEventListener(name, fn) {
    assert(!this.handlers.has(name), 'Listeners cannot survive remounts')
    this.handlers.set(name, fn)
  }
  removeEventListener(name, fn) {
    assert.equal(this.handlers.get(name), fn)
    this.handlers.delete(name)
  }
}
const canvas = new Events(), win = new Events()
globalThis.window = win
globalThis.document = { hidden: false }
const preference = { matches: false }
globalThis.matchMedia = name => name.includes('reduced-motion') ? preference : { matches: false }
const camera = new THREE.PerspectiveCamera(45, 1280 / 800, .1, 100)
camera.position.z = 5
camera.updateMatrixWorld()
let passes = 0
const renderer = {
  extensions: { has: () => false },
  capabilities: { maxVertexTextures: 16 }, xr: {}, shadowMap: {},
  getRenderTarget() { return null },
  setRenderTarget() {},
  render() { passes++ },
}
const e = {
  canvas, scene: new THREE.Scene(), sizes: { width: 1280, height: 800 },
  time: { delta: 16 }, ready: true, navigation: { progress: 1, route: {}, transitioning: false },
  camera: { instance: camera }, renderer: { instance: renderer },
}

const fallback = new InstagramHologram(e)
fallback.update()
assert(fallback.isInteractive(), 'A direct camera cut to SOCIALS can be inspected immediately')
assert.equal(fallback.gpu, undefined, 'The icon is available without floating-point targets')
assert.equal(fallback.uniforms.uParticleVelocity.value, fallback.zeroTexture)
assert.equal(fallback.restTexture, undefined, 'Fallback allocates no simulation maps')
const positions = fallback.geometry.getAttribute('position').array
fallback.destroy()

renderer.extensions.has = key => key === 'EXT_color_buffer_float'
const h = new InstagramHologram(e)
const frames = n => { for (let i=0;i<n;i++) h.update() }
h.prepareWarm()
assert(h.group.visible && h.particles.isPoints && h.uniforms.uMorph.value === 1)
h.finishWarm()
assert(!h.group.visible && h.uniforms.uMorph.value === 0, 'Preloading restores visibility and morph')
const warmPasses = passes
const stage = p => {
  e.navigation.progress = p
  h.update()
  return [h.reveal, h.assembly, h.morph, h.uniforms.uGather.value, h.group.scale.x]
}
const samples = []
for (let i=0;i<=400;i++) {
  const values = stage(.8 + i / 2000)
  assert(values.every(Number.isFinite))
  assert(values.slice(0,4).every(value => value >= 0 && value <= 1))
  if (i) assert(values.every((value,j) => value >= samples[i-1][j] && value - samples[i-1][j] < .025))
  samples.push(values)
}
for (let i=400;i>=0;i--) assert.deepEqual(stage(.8+i/2000), samples[i], 'Reverse is independent of elapsed time')
assert.equal(passes, warmPasses, 'Assembly does not require a compute pass')
stage(1)
assert(h.isInteractive())
const { position, normal, aOrbit, aSeed, uv } = h.geometry.attributes
assert.deepEqual(position.array, positions, 'Fallback and simulated geometry use the same deterministic layout')
assert.equal(position.count, h.count)
assert(h.count >= 160 * 160 && h.count <= 192 * 192, 'Bounded desktop density')
let minY = 0, maxY = 0
for (let i=0;i<h.count;i++) {
  assert.equal(h.restTexture.image.data[i*4+3], aSeed.getX(i))
  for (let k=0;k<3;k++) assert.equal(h.restTexture.image.data[i*4+k], position.array[i*3+k])
  assert(Math.abs(Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i)) - 1) < 1e-6)
  const px = Math.floor(uv.getX(i) * h.restTexture.image.width)
  const py = Math.floor(uv.getY(i) * h.restTexture.image.height)
  assert.equal(px + py * h.restTexture.image.width, i, 'Rendered particle maps to its own simulation texel')
  assert(aOrbit.getX(i) > .18 && aOrbit.getX(i) < 1.9, 'Spiral clears the central aperture and outer arcs')
  assert(Math.abs(aOrbit.getY(i)) < 1.58, 'Particles take a short path into the logo')
  assert(Math.hypot(position.getX(i), position.getY(i)) > .52, 'No central fill in the lens')
  minY = Math.min(minY, aOrbit.getZ(i))
  maxY = Math.max(maxY, aOrbit.getZ(i))
}
assert(minY < -1 && maxY > 1, 'The overhead spiral has real depth')

const event = (x, y, pointerType = 'mouse') => ({
  clientX: x, clientY: y, pointerId: 1, button: 0, target: canvas, pointerType,
})
h.onMove(event(720,350))
h.update()
assert.equal(h.physics.uVelocity.value.length(), 0, 'Entering cannot generate an impulse')
h.onMove(event(800,370))
h.update()
assert(h.physics.uVelocity.value.length() > 0 && h.physics.uVelocity.value.length() <= 8)
assert(h.physics.uPointer.value.distanceTo(h.physics.uPointerFrom.value) > 0, 'The brush sweeps the motion segment')
assert.equal(h.uniforms.uParticleVelocity.value, h.gpu.getCurrentRenderTarget(h.velocity).texture)
assert(passes > warmPasses)
frames(120)
const settled = passes
frames(300)
assert.equal(passes, settled, 'A stationary pointer does not consume GPU passes')
assert.equal(h.physics.uVelocity.value.length(), 0)
assert.equal(h.uniforms.uOffset.value, h.zeroTexture)
assert.equal(h.model.rotation.y, 0, 'The glyph stays readable until deliberately turned')

h.onDown(event(800,370))
h.onMove(event(900,370))
h.update()
assert(h.uniforms.uTurnLight.value > 0 && h.uniforms.uTurnLight.value <= 1)
assert.equal(h.installation.rings.levels[0].material.uniforms.uTurnLight, h.uniforms.uTurnLight)
assert(h.stir > .05, 'Drag mixes the particles')
assert(h.logoYaw > 0 && h.logoYaw < h.targetLogoYaw, 'The handoff starts without a snap')
frames(25)
const front = new THREE.Vector3(0,0,1).applyQuaternion(h.model.quaternion)
const upright = new THREE.Vector3(0,1,0).applyQuaternion(h.model.quaternion)
assert(front.x > .7 && front.z < .8, 'Horizontal drag reveals side depth')
assert(upright.distanceTo(new THREE.Vector3(0,1,0)) < 1e-9)
h.onMove(event(800,370))
frames(90)
assert(h.model.quaternion.angleTo(new THREE.Quaternion()) < 1e-9, 'Reverse drag restores the frontal view')
h.onUp({ ...event(800,370), type: 'pointercancel' })
assert.equal(h.drag, null)
assert.equal(h.yawVelocity, 0)
h.onDown(event(800,370,'touch'))
h.onMove(event(810,381,'touch'))
assert(h.drag && !h.drag.horizontal, 'A short diagonal needs more travel')
h.onMove(event(804,400,'touch'))
h.onMove(event(850,450,'touch'))
h.update()
assert.equal(h.drag, null)
assert(Math.abs(h.logoYaw) < 1e-9, 'A vertical swipe belongs to the journey')
h.onDown(event(800,370,'touch'))
h.onMove(event(945,371,'touch'))
h.update()
assert(h.targetLogoYaw > 1, 'Horizontal touch rotates the object')
h.onBlur()

function coast(fps) {
  e.time.delta = 1000 / fps
  h.logoYaw = 0
  h.targetLogoYaw = 1.2
  h.yawVelocity = 3.3
  frames(fps / 2)
  return h.logoYaw
}
const angle = coast(30)
assert(angle > 1.2 && angle < 1.75, 'Release momentum is bounded')
for (const fps of [60,90,120,144]) assert(Math.abs(coast(fps) - angle) < 1e-10, 'Analytic release is refresh-independent')
e.time.delta = 16
h.logoYaw = 16 * Math.PI + .8
h.targetLogoYaw = h.logoYaw
h.yawVelocity = 0
h.update()
const from = h.model.quaternion.clone()
e.navigation.transitioning = true
stage(.999)
assert(h.model.quaternion.angleTo(from) < 1e-7, 'Departure preserves the inspection pose')
let last = h.model.rotation.y
for (let i=1;i<=30;i++) {
  stage(.999-i*.001)
  const yaw = h.model.rotation.y
  assert(yaw <= last && last-yaw < .07, 'Departure returns by the short arc')
  last = yaw
}
assert.equal(last, 0)
e.navigation.transitioning = false
stage(1)
assert.equal(h.logoYaw, 0)
assert(h.rotateByKey(1))
assert.equal(h.targetLogoYaw, Math.PI / 12)
assert(h.rotateByKey(-1))
assert.equal(h.targetLogoYaw, 0)
e.contactPanel = { isOpen: true }
assert(!h.rotateByKey(1))
h.onDown(event(720,350))
assert.equal(h.drag, null, 'A modal prevents inspection')
e.contactPanel.isOpen = false

preference.matches = true
const clock = h.clock
stage(.92)
assert.equal(h.assembly, 1)
assert.equal(h.morph, 1)
assert.equal(h.reveal, 1)
stage(1)
const resetPasses = passes
h.onDown(event(640,400))
h.onMove(event(720,400))
h.update()
assert.equal(h.logoYaw, h.targetLogoYaw, 'Reduced motion allows direct drag')
h.onUp(event(720,400))
frames(20)
assert.equal(h.yawVelocity, 0)
assert.equal(h.uniforms.uMotion.value, 0)
assert.equal(h.uniforms.uTurnLight.value, 0)
assert.equal(h.uniforms.uStir.value, 0)
assert.equal(h.uniforms.uFlow.value, 0)
assert.equal(h.clock, clock)
assert.equal(passes, resetPasses)
stage(.9)
assert.equal(h.assembly, 0, 'Reduced motion hides the installation outside its stop')
preference.matches = false
stage(1)
document.hidden = true
const hiddenClock = h.clock
h.update()
assert.equal(h.clock, hiddenClock)
assert.equal(h.pointerReady, false)
document.hidden = false
stage(0)
assert.equal(h.group.visible, false)
assert.equal(h.isInteractive(), false)

const resources = [h.linkTexture, h.restTexture, h.zeroTexture, h.geometry, h.material,
  h.offset.material, h.velocity.material, ...h.offset.renderTargets, ...h.velocity.renderTargets]
let disposed = 0
for (const r of resources) r.addEventListener('dispose', () => disposed++)
h.destroy()
h.destroy()
assert.equal(disposed, resources.length, 'Each allocated resource is freed once')
assert.equal(canvas.handlers.size, 0)
assert.equal(win.handlers.size, 0)
assert.equal(h.group.parent, null)

e.sizes = { width: 390, height: 844, pixelRatio: 2 }
const phone = new InstagramHologram(e)
e.navigation.progress = .97
phone.update()
const overhead = phone.group.scale.x
e.navigation.progress = 1
phone.update()
assert.equal(phone.count, 128 * 128)
assert(phone.group.scale.x > overhead && phone.uniforms.uProjection.value > 700)
e.sizes = { width: 844, height: 390, pixelRatio: 2 }
phone.update()
assert(phone.group.scale.x < overhead && phone.group.scale.x > .65)
phone.destroy()
assert.equal(win.handlers.size, 0)
console.log('PASS: orbital volume, reversible assembly, deterministic geometry, steering at 30–144 Hz, active and sleeping GPU brush, touch, reduced motion, fallback, remount, disposal.')
