import assert from 'node:assert/strict'
import * as THREE from 'three'
import { Config } from '../src/Experience/Config.js'
import LensPass from '../src/Experience/LensPass.js'
import { createFractureUniforms } from '../src/Experience/World/FractureMotion.js'
import { applyIntroSurface } from '../src/Experience/World/IntroSurface.js'

const close = (a,b) => assert.ok(Math.abs(a-b) < 1e-7, `${a} != ${b}`)
function setup(hz = 60) {
  const lens = new LensPass()
  lens.setSize(1280, 720)
  const camera = new THREE.PerspectiveCamera(45, 16 / 9, .1, 600)
  camera.position.z = 6
  const core = {
    fractureUniforms: createFractureUniforms(),
    fractureAsset: new THREE.Group(), fracturesReady: true,
    shardCenters: [-1, 0, 1].map(x => new THREE.Vector3(x, 0, 0)),
  }
  const e = {
    camera: { instance: camera }, time: { delta: 1000 / hz },
    navigation: { portal: { active: false }, progress: .55, transitioning: true, reducedMotion: { matches: false } },
    intro: { active: false }, world: { planetCore: core }, sizes: { width: 1280, height: 720, pixelRatio: 1 },
  }
  const step = (level = 0, ripple = false) => lens.motion.update(e, level, ripple)
  assert.equal(step(), 0)
  assert.equal(lens.uniforms.uShutter.value, 0)
  return { lens, u: lens.uniforms, step, e, camera, core }
}

// Track a real projected point through the same transforms as the shader.
function reprojection(point, camera, u) {
  const clip = new THREE.Vector4(...point.clone().project(camera).toArray(), 1)
  const prev = clip.applyMatrix4(u.uInvProjection.value).applyMatrix4(u.uViewToPrevious.value)
  return prev.divideScalar(prev.w)
}
let reference
for (const hz of [30, 60, 90, 120, 144]) {
  const { lens, camera, u, step } = setup(hz)
  const point = new THREE.Vector3(.2, .3, -4)
  const start = point.clone().project(camera)
  camera.position.x += 8 / hz
  const bias = step()
  const previous = reprojection(point, camera, u)
  close(previous.x, start.x)
  close(previous.y, start.y)
  const movement = (previous.x - point.clone().project(camera).x) * 640 * u.uShutter.value
  assert.ok(movement > 0 && bias > 0 && bias <= Config.optics.atmosphereBlur)
  if (reference === undefined) reference = movement
  close(movement, reference)
  camera.position.x = 0
  step()
  close((reprojection(point, camera, u).x - start.x) * 640 * u.uShutter.value, -movement)
  camera.rotateY(.08)
  camera.fov = 49
  camera.updateProjectionMatrix()
  step()
  close(reprojection(point, camera, u).x, start.x)
  lens.dispose()
}

const { lens, step, u, e, camera, core } = setup()
const sharp = () => {
  assert.equal(u.uShutter.value, 0)
  assert.equal(u.uDispersion.value, 0)
  assert.equal(u.uBurstMotion.value, false)
}
const burst = core.fractureUniforms
burst.uBurstTargets.value[1].set(1, 0, -4)
burst.uShardTargets.value[1].set(2, 0, -10)
burst.uBurst.value = .1
step()
assert.equal(u.uBurstMotion.value, true)
close(u.uShifts.value[1].x, -.2)
close(u.uShifts.value[1].z, .82)
burst.uBurst.value = 0
step()
close(u.uShifts.value[1].x, .2)
close(u.uShifts.value[1].z, -.82)

for (const [owner,key,value] of [
  [e.navigation.reducedMotion,'matches',true], [e.camera,'isDragging',true],
  [e,'contactPanel',{isOpen:true}], [e,'explorePanel',{isOpen:true}], [e.time,'delta',64],
  [e.time,'delta',0], [e.intro,'active',true], [e.navigation.portal,'active',true],
]) {
  const original = owner[key]
  camera.position.x += .2
  step()
  assert.ok(u.uShutter.value > 0 && u.uDispersion.value > 0)
  owner[key] = value
  assert.equal(step(), 0)
  sharp()
  owner[key] = original
  step()
  sharp()
}
camera.position.z += 20
step()
sharp()
camera.rotateY(1.3)
step()
sharp()
step(1)
assert.ok(u.uTrailLimit.value <= 4 && u.uShutter.value > 0)
assert.equal(u.uDispersion.value, 0)
step(2)
sharp()
step()
step(0,true)
sharp()
step()
step()
lens.setSize(780, 1688)
sharp()
close(u.uTexel.value.x, 1 / 780)
close(u.uTexel.value.y, 1 / 1688)
step()
step()
e.navigation.transitioning = false
e.navigation.progress = .7
assert.equal(step(), 0)
sharp()
assert.ok(u.uEdge.value > 0 && u.uEdge.value <= 1)
lens.dispose()

const map = new THREE.Texture()
const mat = new THREE.MeshStandardMaterial({ map })
mat.normalScale.set(1,-1)
applyIntroSurface(mat, { planet:true, sunDirection:new THREE.Vector3(1,0,0) })
assert.equal(mat.bumpMap, map)
close(mat.bumpScale, 1.25 * Config.optics.bumpIntensity)
close(mat.normalScale.y, -.6 * Config.optics.bumpIntensity)
mat.dispose()
map.dispose()
console.log('PASS: camera reprojection, FOV, exposure at 30–144 Hz, reversible shards, cuts, stops, accessibility, budgets, buffer resize and relief.')
