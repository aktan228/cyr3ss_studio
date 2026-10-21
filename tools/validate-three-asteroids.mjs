import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const root = path.resolve(process.argv[2] || path.join(import.meta.dirname, '..'))
const load = file => import(pathToFileURL(path.join(root, file)).href)
const THREE = await load('node_modules/three/build/three.module.js')
const { createJourneyPath, journeyPose, VISIT_STOPS, arrivalDistance } = await load('src/Experience/JourneyPath.js')
const { default: Navigation } = await load('src/Experience/SceneNavigation.js')
const { applyFractureMotion, createFractureUniforms, fracturePhases, assignShardTargets } = await load('src/Experience/World/FractureMotion.js')

function element() {
  return { disabled: false, hidden: false, textContent: '', dataset: {}, handlers: {},
    style: { setProperty() {} }, addEventListener(name, fn) { this.handlers[name] = fn }, removeEventListener() {},
    setAttribute() {}, removeAttribute() {}, focus() {} }
}

function setup(aspect) {
  const steps = Array.from({ length: 6 }, element)
  const rail = element(); rail.querySelectorAll = () => steps
  const title = element(), caption = element(); caption.querySelector = () => title
  const elements = { '.world-route': rail, '#scroll-hint': element(), '#world-status': element(), '#asteroid-caption': caption }
  globalThis.document = { hidden: false, body: { dataset: {} }, querySelector: selector => elements[selector] }
  globalThis.window = { addEventListener() {}, removeEventListener() {} }
  globalThis.matchMedia = () => ({ matches: false })
  const camera = {
    instance: new THREE.PerspectiveCamera(45, aspect, 0.1, 600), focus: new THREE.Vector3(),
    distance: aspect < 1 ? 14 : 8.5, targetDistance: 8.5, isDragging: false, angularVelocity: { x: 0, y: 0 },
    homeQuaternion: new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.12, 2.15, 0, 'YXZ')),
    updateCameraTransform() {
      this.instance.position.set(0, 0, this.distance).applyQuaternion(this.orbitQuaternion).add(this.focus)
      this.instance.up.set(0, 1, 0).applyQuaternion(this.orbitQuaternion)
      this.instance.lookAt(this.focus)
    },
  }
  camera.orbitQuaternion = camera.homeQuaternion.clone()
  camera.updateCameraTransform()
  const core = { group: { visible: true }, fracture: 0, setFracture(p) { this.fracture = p }, setFlightAxis() {}, setBurstTargets(targets) { this.burstTargets = targets }, setShardTargets(targets) { this.targets = targets } }
  const experience = { ready: true, camera, canvas: element(), sizes: { width: aspect * 900, height: 900 }, time: { delta: 16 },
    world: { instagram: { setTarget(target) { this.target = target.clone() } }, iceAsteroid: { group: { visible: false }, setTarget(target) { this.target = target.clone() } }, planetCore: core, stars: { setReveal() {} }, nebula: { setReveal() {} } },
    intro: { fitCamera() { camera.updateCameraTransform() } },
  }
  return { navigation: new Navigation(experience), camera, core }
}

for (const aspect of [1440 / 900, 390 / 844]) {
  // Real wheel handler: even a one-pixel gesture must leave every stop,
  // and repeated tiny deltas must accumulate instead of snapping back.
  const input = setup(aspect), inputNav = input.navigation
  const wheel = deltaY => inputNav.onWheel({ deltaY, deltaMode: 0, ctrlKey: false, target: { closest: () => null } })
  wheel(1)
  assert.ok(inputNav.targetProgress > 0, 'Small wheel input must leave HOME immediately')
  const before = inputNav.progress
  inputNav.update()
  assert.ok(inputNav.progress > before, 'Input is applied in the next frame')
  assert.ok(inputNav.progress / inputNav.targetProgress > 0.2, 'The first frame must give a responsive movement')
  for (let i = 0; i < 20; i++) wheel(1)
  assert.ok(inputNav.targetProgress > 0.005, 'Trackpad deltas accumulate')
  for (const stop of VISIT_STOPS.slice(1, -1)) {
    inputNav.targetProgress = stop; inputNav.progress = stop
    wheel(1); assert.ok(inputNav.targetProgress > stop, 'Small input leaves an asteroid forward')
    inputNav.targetProgress = stop; inputNav.progress = stop
    wheel(-1); assert.ok(inputNav.targetProgress < stop, 'Small input leaves an asteroid backward')
  }
  inputNav.targetProgress = 0.49; inputNav.advance(0.04)
  assert.equal(inputNav.targetProgress, 0.5, 'Crossing a stop still allows orbiting')
  inputNav.targetProgress = 0.51; inputNav.advance(-0.04)
  assert.equal(inputNav.targetProgress, 0.5, 'Stops are caught in reverse too')
  inputNav.destroy()
  const { navigation: nav, camera, core } = setup(aspect)
  const route = createJourneyPath(camera)
  assert.equal(route.targets.length, 5)
  const secondLeg = route.targets[1].clone().sub(route.targets[0])
  const thirdLeg = route.targets[2].clone().sub(route.targets[1])
  assert.ok(secondLeg.dot(route.turnSides[0]) > 12, 'The second asteroid lies down the right corridor')
  assert.ok(thirdLeg.dot(route.turnSides[1]) < -15, 'The third asteroid lies down the left corridor from the second')
  for (const [start, end, index] of VISIT_STOPS.slice(1, -1).map((start, i) => [start, VISIT_STOPS[i+2], i+2])) {
    const position = new THREE.Vector3(), focus = new THREE.Vector3()
    journeyPose(route, start + (end - start) * 0.12, position, focus, new THREE.Vector3())
    assert.ok(position.distanceTo(route.positions[index]) < 1e-8, 'Turn toward the corridor before flying')
    assert.ok(focus.distanceTo(route.focuses[index]) > 0.5, 'The turn changes camera orientation immediately')
  }
  for (const [index, progress] of VISIT_STOPS.entries()) {
    const position = new THREE.Vector3(), focus = new THREE.Vector3(), up = new THREE.Vector3()
    journeyPose(route, progress, position, focus, up)
    assert.ok(position.toArray().every(Number.isFinite))
    if (index) {
      assert.ok(focus.distanceTo(route.targets[index - 1]) < 1e-8)
      assert.ok(Math.abs(position.distanceTo(focus) - arrivalDistance(camera)) < 1e-8)
    }
  }
  for (const progress of [0, 0.08, 0.16, 0.24, 0.26]) {
    const position = new THREE.Vector3(), focus = new THREE.Vector3()
    journeyPose(route, progress, position, focus, new THREE.Vector3())
    assert.ok(position.distanceTo(route.start) < 1e-8, 'Camera waits for the explosion to clear the screen')
    assert.ok(focus.length() < 1e-8)
  }
  camera.instance.updateMatrixWorld(true)
  for (const target of route.burstTargets) {
    const ndc = target.clone().project(camera.instance)
    assert.ok(Math.abs(ndc.x) > 1.25 || Math.abs(ndc.y) > 1.25, 'Explosion targets must leave the viewport')
  }
  let clearance = Infinity
  for (let i = 400; i <= 1000; i++) {
    const position = new THREE.Vector3()
    journeyPose(route, i / 1000, position, new THREE.Vector3(), new THREE.Vector3())
    clearance = Math.min(clearance, ...route.targets.map(center => center.distanceTo(position)))
  }
  assert.ok(clearance > 1.6, `Camera must pass beside outgoing chunks: ${clearance}`)
  const settle = () => { for (let i = 0; i < 400; i++) nav.update() }
  nav.select(0.14); settle()
  assert.equal(nav.progress, 0.14)
  assert.ok(core.fracture > 0 && core.fracture < 1)
  const pausedPosition = camera.instance.position.clone()
  settle()
  assert.equal(nav.progress, 0.14)
  assert.ok(camera.instance.position.distanceTo(pausedPosition) < 1e-8, 'No autoplay after scroll stops')
  for (const [index, stop] of VISIT_STOPS.entries()) {
    if (!index) continue
    nav.select(stop); settle()
    assert.equal(nav.progress, stop)
    assert.equal(nav.transitioning, false)
    assert.equal(nav.index, index)
    assert.equal(core.fracture, 1)
    assert.ok(camera.focus.distanceTo(index === 5 ? nav.experience.world.instagram.target : index === 4 ? nav.experience.world.iceAsteroid.target : core.targets[index - 1]) < 1e-8)
  }
  for (const stop of [...VISIT_STOPS].reverse().slice(1)) { nav.select(stop); settle(); assert.equal(nav.progress, stop) }
  assert.equal(core.fracture, 0)
  assert.equal(nav.experience.world.iceAsteroid.group.visible, false)
  assert.equal(nav.route, null)
  assert.ok(camera.focus.length() < 1e-8)
  nav.reducedMotion.matches = true
  nav.select(0.5); settle()
  assert.equal(nav.transitioning, false)
  assert.ok(camera.focus.distanceTo(core.targets[0]) < 1e-8)
  nav.select(1); settle()
  assert.equal(document.body.dataset.world, 'socials')
  assert.ok(camera.focus.distanceTo(nav.experience.world.instagram.target) < 1e-8)
  nav.select(0); settle()
  assert.equal(core.fracture, 0)
  nav.destroy()
  console.log(JSON.stringify({ aspect, visits: 5, reverseAssembly: true, noAutoplay: true, reducedMotion: true, cameraClearance: clearance }))
}

for (const suffix of ['', '-mobile']) {
  const filename = `planet-eroding-shards${suffix}`
  const metadata = JSON.parse(fs.readFileSync(path.join(root, `public/models/${filename}.json`)))
  assert.equal(metadata.shards, 3)
  assert.equal(metadata.parts.length, 3)
  assert.equal(metadata.closedManifold, true)
  assert.equal(metadata.asteroidMorph, true)
  assert.ok(metadata.asteroidVolumes.every(volume => volume > 0))
  assert.ok(metadata.minVolume > 0)
  const bytes = fs.readFileSync(path.join(root, `public/models/${filename}.glb`))
  assert.equal(bytes.toString('utf8', 0, 4), 'glTF')
  assert.equal(bytes.readUInt32LE(8), bytes.length)
  const jsonLength = bytes.readUInt32LE(12)
  const gltf = JSON.parse(bytes.toString('utf8', 20, 20 + jsonLength))
  assert.equal(gltf.meshes[0].primitives.length, 2)
  const ids = new Set()
  const binaryOffset = 28 + jsonLength
  for (const primitive of gltf.meshes[0].primitives) {
    assert.ok('_FRACTURE_CENTER' in primitive.attributes && '_FRACTURE_AXIS' in primitive.attributes)
    assert.ok('_ASTEROID_POSITION' in primitive.attributes && '_ASTEROID_NORMAL' in primitive.attributes)
    const accessor = gltf.accessors[primitive.attributes._FRACTURE_PARAMS]
    const view = gltf.bufferViews[accessor.bufferView]
    assert.equal(accessor.componentType, 5126)
    const offset = binaryOffset + (view.byteOffset || 0) + (accessor.byteOffset || 0)
    for (let i = 0; i < accessor.count; i++) ids.add(Math.round(bytes.readFloatLE(offset + i * (view.byteStride || 12) + 8)))
  }
  const readAttribute = index => {
    const a = gltf.accessors[index], v = gltf.bufferViews[a.bufferView]
    const offset = binaryOffset + (v.byteOffset || 0) + (a.byteOffset || 0)
    const result = new Float32Array(a.count * 3)
    for (let i = 0; i < a.count; i++) for (let c = 0; c < 3; c++) result[i * 3 + c] = bytes.readFloatLE(offset + i * (v.byteStride || 12) + c * 4)
    return result
  }
  let checked = 0
  for (const primitive of gltf.meshes[0].primitives) {
    const attrs = primitive.attributes
    const rock = readAttribute(attrs._ASTEROID_POSITION), centers = readAttribute(attrs._FRACTURE_CENTER), normals = readAttribute(attrs._ASTEROID_NORMAL)
    for (let i = 0; i < rock.length; i += 3) {
      const radius = Math.hypot(rock[i]-centers[i],rock[i+1]-centers[i+1],rock[i+2]-centers[i+2])
      assert.ok(radius > 0.25 && radius < 0.55, 'Finished asteroids must have a compact boulder silhouette, no central cone')
      const normalLength = Math.hypot(normals[i],normals[i+1],normals[i+2])
      assert.ok(Math.abs(normalLength-1) < 0.001)
      checked++
    }
  }
  assert.ok(checked > 1000)
  const { default: Chips } = await load('src/Experience/World/CrumblingChips.js')
  const cut = gltf.meshes[0].primitives.find(p => gltf.materials[p.material].name.includes('Interior'))
  const geometry = new THREE.BufferGeometry()
  for (const [name, key] of Object.entries({position:'POSITION',fractureCenter:'_FRACTURE_CENTER',fractureParams:'_FRACTURE_PARAMS'})) geometry.setAttribute(name,new THREE.BufferAttribute(readAttribute(cut.attributes[key]),3))
  const chips = new Chips(geometry)
  assert.equal(chips.count,24)
  assert.equal(chips.material.emissive.getHex(),0)
  const centers = [0, 1, 2].map(label => chips.chips.find(chip => chip.label === label).center.clone())
  const sourceRotation = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(
    new THREE.Vector3(-0.22156131, 0.46563625, -3.79563856), new THREE.Vector3(),
    new THREE.Vector3(-0.60443091, 0.78721559, 0.12229037))).invert()
  // Sweep entry orbits and a range of model scales, using conservative spheres:
  // wedges fit radius .8; finished rocks fit radius .55 around their pivots.
  for (const scale of [2, 2.5, 3]) for (let orbit = 0; orbit < 100; orbit++) {
    const { camera } = setup(1.6)
    camera.orbitQuaternion.setFromEuler(new THREE.Euler(-1.2 + 2.4 * (orbit % 10) / 9, Math.floor(orbit / 10) * Math.PI / 5, 0, 'YXZ'))
    camera.updateCameraTransform()
    const inverse = new THREE.Matrix4().compose(new THREE.Vector3(), sourceRotation, new THREE.Vector3(scale, scale, scale)).invert()
    const rawTargets = createJourneyPath(camera).targets.slice(0, 3).map(target => target.clone().applyMatrix4(inverse))
    const assigned = assignShardTargets(centers, rawTargets)
    assert.equal(new Set(assigned).size, 3)
    for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) {
      const start = centers[i].clone().sub(centers[j]).multiplyScalar(4)
      assert.ok(start.length() > 1.6, 'Separated wedges have room to rotate and morph')
      const travel = assigned[i].clone().sub(assigned[j]).sub(start)
      const t = THREE.MathUtils.clamp(-start.dot(travel) / travel.lengthSq(), 0, 1)
      assert.ok(start.addScaledVector(travel, t).length() > 1.1, 'Finished asteroids must not intersect on their way to the stops')
    }
  }
  const targets=[new THREE.Vector3(-2,0,-3),new THREE.Vector3(2,0,-13),new THREE.Vector3(0,0,-23)]
  for (const erosion of [0,0.1,0.3,0.6,0.95,1]) {
    chips.setProgress(0.6,erosion,targets,new THREE.Vector3(0,0,1))
    assert.ok(chips.mesh.instanceMatrix.array.every(Number.isFinite),'Secondary chip transforms must remain finite')
    assert.equal(chips.mesh.visible,erosion>0 && erosion<1)
  }
  chips.mesh.geometry.dispose();chips.mesh.dispose();chips.material.dispose();geometry.dispose()
  assert.deepEqual([...ids].sort(), [0, 1, 2], 'The asset must contain exactly three fragment IDs')
  console.log(JSON.stringify({ asset: filename, bytes: bytes.length, fragmentIds: [...ids].sort(), closedSolids: true }))
}
for (let i = 0; i <= 1000; i++) {
  const phases = fracturePhases(i / 1000)
  if (phases.separation < 1) assert.equal(phases.turn + phases.erosion + phases.arrangement, 0)
  if (phases.erosion < 1) assert.equal(phases.arrangement, 0)
  if (phases.erosion < 1) assert.equal(phases.arrangement, 0)
}
const uniforms = createFractureUniforms()
assert.equal(uniforms.uShardTargets.value.length, 3)
const { applyRockSurface } = await load('src/Experience/World/RockSurface.js')
const material = new THREE.MeshStandardMaterial()
applyRockSurface(material)
applyFractureMotion(material, uniforms)
const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader }
material.onBeforeCompile(shader)
assert.ok(shader.vertexShader.includes('uniform vec3 uShardTargets[3]'))
assert.ok(shader.vertexShader.includes('mix(mix(separatedCenter, burstTarget, uBurst), target, uArrange)'))
assert.equal(shader.uniforms.uBreak, uniforms.uBreak)
assert.equal(shader.uniforms.uErode, uniforms.uErode)
assert.ok(shader.vertexShader.includes('mix(position, asteroidPosition, uErode)'))
assert.ok(shader.fragmentShader.includes('float rockLightness'))
assert.ok(shader.fragmentShader.includes('rockNoise(vRockPosition * 110.0)'))
assert.equal(material.emissive.getHex(),0)
console.log('Three asteroid assets, scroll states, reversal, touch-size framing and shader bindings passed.')

const { journeyEffects, HyperShiftShader } = await load('src/Experience/HyperShift.js')
assert.equal(journeyEffects(0).warp, 0)
assert.equal(journeyEffects(0).flash, 0)
assert.equal(journeyEffects(0.025).flash, 0)
for (const p of [0.30, 0.32, 0.35, 0.38]) assert.equal(journeyEffects(p).warp, 1, 'Repositioning is concealed by the full tunnel')
for (const p of [0.5, 0.75, 1]) assert.deepEqual(journeyEffects(p), { warp: 0, flash: 0 })
for (let i = 0; i <= 1000; i++) {
  const p = i / 1000
  assert.deepEqual(journeyEffects(p, true), { warp: 0, flash: 0 })
  const { warp, flash } = journeyEffects(p)
  assert.equal(flash, 0, 'Planet explosion visuals are disabled throughout the route')
  assert.ok(warp >= 0 && warp <= 1 && flash >= 0 && flash <= 1)
}
assert.ok(HyperShiftShader.fragmentShader.includes('uniform float uWarp'))
assert.ok(shader.vertexShader.includes('float spinAngle = uSpin * fractureParams.x'))
assert.equal(shader.uniforms.uBurst, uniforms.uBurst)
assert.equal(shader.uniforms.uBurstTargets, uniforms.uBurstTargets)
console.log('Explosion leaves desktop/mobile viewport; hyper shift, spinning fragments, reverse scroll and reduced motion passed.')
