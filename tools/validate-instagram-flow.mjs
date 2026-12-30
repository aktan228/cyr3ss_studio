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
  addEventListener(name, fn) { this.handlers.set(name, fn) }
  removeEventListener(name) { this.handlers.delete(name) }
}
const canvas = new Events(), win = new Events()
globalThis.window = win
globalThis.document = { hidden: false, querySelector: () => null }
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
assert.equal(h.isInteractive(),false,'Interaction waits until installation assembly completes')
assert.equal(h.particles.visible,true,'Incoming energy uses the same particles before the icon assembles')
assert.equal(h.uniforms.uShape.value,0,'The initial shape is Instagram')
for(let i=0;i<130;i++) h.update()
assert.equal(h.gpu, undefined, 'The icon remains available without float render targets')
assert.equal(h.geometry.instanceCount, h.count)
assert([128,160].includes(Math.sqrt(h.count)))
const mesh = h.particles
h.shapeTarget = 1
for (let i=0;i<32;i++) h.update()
const halfway = h.uniforms.uShape.value
assert(halfway > .4 && halfway < .5)
h.shapeTarget = 0
h.update()
assert(h.uniforms.uShape.value < halfway && h.uniforms.uShape.value > halfway - .02)
h.shapeTarget = 1
for (let i=0;i<80;i++) h.update()
assert.equal(h.uniforms.uShape.value,1)
assert.equal(h.particles,mesh)
assert.equal(h.uniforms.uC3.value.image.data.length,4*h.count)
assert(h.uniforms.uC3.value.image.data.every(Number.isFinite))
assert.equal(h.isInteractive(),true)
assert.equal(h.uniforms.uParticleVelocity.value,h.zeroTexture,'Fallback has a valid zero velocity sampler')
const seeds=h.geometry.getAttribute('aSeed'), normals=h.geometry.getAttribute('aNormal')
for(let i=0;i<h.count;i++) {
  assert.equal(h.restTexture.image.data[i*4+3],seeds.getX(i),'Physics and visible flights share the same particle phase')
  for(let axis=0;axis<3;axis++) assert.equal(h.normalTexture.image.data[i*4+axis],normals.array[i*3+axis])
}
const initialRotation=h.logoYaw
const previousTime=h.uniforms.uTime.value
const previousFlow=h.uniforms.uFlow.value
h.update()
assert.equal(h.uniforms.uPreviousTime.value,previousTime,'Colour calculation receives the previous deformation time')
assert.equal(h.uniforms.uPreviousFlow.value,previousFlow,'Transition glow receives the previous shape amount')
assert.equal(h.uniforms.uFrameDt.value,.016)
assert.ok(h.logoYaw < initialRotation,'Clockwise spin continues on C3')
let steps = 0, disposed = false
h.gpu = { compute() { steps++ }, getCurrentRenderTarget() { return { texture: h.zeroTexture } }, dispose() { disposed = true } }
h.physics = Object.fromEntries(['uReset', 'uActive', 'uDt'].map(k => [k, { value: 0 }]))
for (const k of ['uAxis', 'uVelocity', 'uPointer', 'uPointerFrom']) h.physics[k] = { value: new THREE.Vector3() }
const move = (x, y) => h.onMove({ clientX: x, clientY: y, target: canvas, pointerId: 1 })
move(720, 350)
h.update()
assert.ok(h.physics.uVelocity.value.length() < 1e-9, 'Entering the canvas cannot generate an impulse')
assert.equal(h.uniforms.uParticleVelocity.value,h.zeroTexture,'Rendered speed receives the compute output texture')
for (let i = 0; i < 300; i++) h.update()
assert.ok(Math.abs(h.logoYaw) > .5, 'Auto rotation is running during the stationary pointer test')
assert.ok(h.physics.uVelocity.value.length() < 1e-9, 'Rotation under a stationary pointer cannot sustain a hole')
move(800, 370)
h.update()
assert.ok(h.physics.uVelocity.value.length() > 0, 'A moving pointer pushes particles')
assert.ok(h.physics.uPointer.value.distanceTo(h.physics.uPointerFrom.value) > 0, 'The brush sweeps the path between frames')
for (let i = 0; i < 180; i++) h.update()
assert.ok(h.physics.uVelocity.value.length() < 1e-8, 'The brush settles after the pointer stops')
const yaw = h.logoYaw
h.onDown({ clientX: 800, clientY: 370, target: canvas, pointerId: 1, button: 0 })
move(900,370)
for (let i=0;i<60;i++) h.update()
assert(h.logoYaw > yaw + .8, 'Horizontal drag rotates the sign')
move(800,370)
for (let i=0;i<60;i++) h.update()
assert(Math.abs(h.logoYaw-yaw)<.01,'Reverse drag restores the starting orientation')
h.onUp({pointerId:1})
h.onLeave()
h.update()
assert.equal(h.drag, null)
assert.equal(h.physics.uActive.value, 0)
assert.ok(h.physics.uVelocity.value.length() < 1e-8, 'Pointer momentum settles after leaving')
preference.matches = true
h.shapeTarget = 0
const clock = h.clock
h.update()
assert.equal(h.uniforms.uShape.value,0,'Reduced motion changes shape immediately')
assert.equal(h.physics.uReset.value, 1)
assert.equal(h.uniforms.uMotion.value, 0)
assert.equal(h.uniforms.uStir.value, 0)
assert.equal(h.uniforms.uFlow.value, 0)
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
preference.matches=true
e.navigation.progress=1
h.assembly=0
h.update()
assert.equal(h.assembly,1,'Reduced motion presents the complete installation immediately')
assert.equal(h.reveal,1)
e.navigation.progress=.8
h.update()
assert.equal(h.assembly,0,'Reduced motion removes the installation immediately on departure')
preference.matches=false
e.navigation.progress=1
for(let i=0;i<130;i++)h.update()
e.navigation.progress = 0
h.update()
for(let i=0;i<130;i++)h.update()
assert.equal(h.group.visible, false)
assert.equal(h.isInteractive(),false)
let normalsDisposed=false
h.normalTexture.addEventListener('dispose',()=>{normalsDisposed=true})
h.destroy()
assert.equal(normalsDisposed,true,'The flight normal texture is freed')
assert.equal(disposed, true)
assert.equal(canvas.handlers.size, 0)
assert.equal(win.handlers.size, 0)
assert.equal(h.group.parent, null)
console.log('PASS: stationary cursor across rotation, swept brush, settling, drag mixing, fallback, reduced motion, hidden tab, navigation and disposal. GPU shader appearance requires browser verification.')
