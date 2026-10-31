import assert from 'node:assert/strict'
import * as THREE from 'three'
import InstagramHologram from '../src/Experience/World/InstagramHologram.js'

class Events {
  handlers = new Map()
  addEventListener(name, fn) { this.handlers.set(name, fn) }
  removeEventListener(name) { this.handlers.delete(name) }
}
const canvas = new Events(), win = new Events(), contact = { hidden: true }
globalThis.window = win
globalThis.document = { hidden: false, querySelector: () => contact }
const preference = { matches: false }
globalThis.matchMedia = () => preference
const camera = new THREE.PerspectiveCamera(45, 1280 / 800, .1, 100)
camera.position.z = 5
camera.updateMatrixWorld()
const e = {
  canvas, scene: new THREE.Scene(), sizes: { width: 1280, height: 800 },
  time: { delta: 16 }, ready: true, navigation: { progress: 1, route: {}, transitioning: false },
  camera: { instance: camera }, renderer: { instance: { extensions: { has: () => false } } },
}
const h = new InstagramHologram(e)
h.update()
assert.equal(h.gpu, undefined, 'The icon remains available without float render targets')
assert.equal(h.geometry.instanceCount, 192 * 192)
assert.equal(contact.hidden, false)
const seeds=h.geometry.getAttribute('aSeed'), normals=h.geometry.getAttribute('aNormal')
for(let i=0;i<h.count;i++) {
  assert.equal(h.restTexture.image.data[i*4+3],seeds.getX(i),'Physics and visible flights share the same particle phase')
  for(let axis=0;axis<3;axis++) assert.equal(h.normalTexture.image.data[i*4+axis],normals.array[i*3+axis])
}
const initialRotation=h.rotation
h.update()
assert.ok(Math.abs((h.rotation-initialRotation)/.016-.32)<1e-9,'Automatic rotation completes a turn in approximately 20 seconds')
let steps = 0, disposed = false
h.gpu = { compute() { steps++ }, getCurrentRenderTarget() { return { texture: h.zeroTexture } }, dispose() { disposed = true } }
h.physics = Object.fromEntries(['uReset', 'uActive', 'uDt'].map(k => [k, { value: 0 }]))
for (const k of ['uAxis', 'uVelocity', 'uPointer', 'uPointerFrom']) h.physics[k] = { value: new THREE.Vector3() }
const move = (x, y) => h.onMove({ clientX: x, clientY: y, target: canvas, pointerId: 1 })
move(720, 350)
h.update()
assert.ok(h.physics.uVelocity.value.length() < 1e-9, 'Entering the canvas cannot generate an impulse')
for (let i = 0; i < 300; i++) h.update()
assert.ok(h.rotation > .5, 'Auto rotation is running during the stationary pointer test')
assert.ok(h.physics.uVelocity.value.length() < 1e-9, 'Rotation under a stationary pointer cannot sustain a hole')
move(800, 370)
h.update()
assert.ok(h.physics.uVelocity.value.length() > 0, 'A moving pointer pushes particles')
assert.ok(h.physics.uPointer.value.distanceTo(h.physics.uPointerFrom.value) > 0, 'The brush sweeps the path between frames')
for (let i = 0; i < 180; i++) h.update()
assert.ok(h.physics.uVelocity.value.length() < 1e-8, 'The brush settles after the pointer stops')
h.onDown({ clientX: 800, clientY: 370, target: canvas, pointerId: 1, button: 0 })
move(900, 370)
h.update()
assert.ok(h.stir > .1, 'Dragging increases internal mixing')
h.onLeave()
h.update()
assert.equal(h.drag, null)
assert.equal(h.physics.uActive.value, 0)
assert.equal(h.physics.uVelocity.value.length(), 0)
preference.matches = true
const clock = h.clock
h.update()
assert.equal(h.physics.uReset.value, 1)
assert.equal(h.uniforms.uMotion.value, 0)
assert.equal(h.uniforms.uStir.value, 0)
assert.equal(h.clock, clock)
const resetSteps = steps
h.update()
assert.equal(steps, resetSteps, 'Reduced motion stops further compute passes')
preference.matches = false
h.update()
document.hidden = true
const hiddenSteps = steps
h.update()
assert.equal(steps, hiddenSteps)
assert.equal(h.pointerReady, false)
document.hidden = false
e.navigation.progress = 0
h.update()
assert.equal(h.group.visible, false)
assert.equal(contact.hidden, true)
let normalsDisposed=false
h.normalTexture.addEventListener('dispose',()=>{normalsDisposed=true})
h.destroy()
assert.equal(normalsDisposed,true,'The flight normal texture is freed')
assert.equal(disposed, true)
assert.equal(canvas.handlers.size, 0)
assert.equal(win.handlers.size, 0)
assert.equal(h.group.parent, null)
console.log('PASS: stationary cursor across rotation, swept brush, settling, drag mixing, fallback, reduced motion, hidden tab, navigation and disposal. GPU shader appearance requires browser verification.')
