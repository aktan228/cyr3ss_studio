import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const root = path.resolve(process.argv[2] || path.join(import.meta.dirname, '..'))
const assetRoot = path.resolve(process.argv[3] || path.join(root, 'public/models'))
const load = file => import(pathToFileURL(path.join(root, file)).href)
const THREE = await load('node_modules/three/build/three.module.js')
const { createJourneyPath, journeyPose, VISIT_STOPS, arrivalDistance } = await load('src/Experience/JourneyPath.js')
const { default: Navigation } = await load('src/Experience/SceneNavigation.js')
const { applyFractureMotion, createFractureUniforms, fracturePhases, assignBurstExits, SHARD_OPEN_DISTANCE } = await load('src/Experience/World/FractureMotion.js')

assert.deepEqual(VISIT_STOPS, [0, .5, .7, .8, 1], 'Only three asteroid stops precede Instagram')

function element() {
  return { disabled: false, hidden: false, textContent: '', dataset: {}, handlers: {},
    style: { setProperty() {} }, addEventListener(name, fn) { this.handlers[name] = fn }, removeEventListener() {},
    setAttribute() {}, removeAttribute() {}, focus() {} }
}

function setup(aspect) {
  const steps = Array.from({ length: 5 }, element)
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
  const core = { group: { visible: true }, fracture: 0, setFracture(p) { this.fracture = p }, setShardRoute(targets, views, exits) { this.targets = targets; this.views = views; this.burstTargets = exits } }
  const experience = { ready: true, camera, canvas: element(), sizes: { width: aspect * 900, height: 900 }, time: { delta: 16 },
    world: { instagram: { setTarget(target) { this.target = target.clone() } }, planetCore: core, stars: { setReveal() {} }, nebula: { setReveal() {} } },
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
  inputNav.inputStopHeld = false; inputNav.targetProgress = 0.51; inputNav.advance(-0.04)
  assert.equal(inputNav.targetProgress, 0.5, 'Stops are caught in reverse too')
  inputNav.destroy()
  // Input owns the route: no queued movement after releasing wheel/touch,
  // and one continuous gesture cannot carry the user past a visit stop.
  const manual=setup(aspect), scrub=manual.navigation
  let clock=0
  const gesture=(delta,gap=16)=>scrub.onWheel({deltaY:delta,deltaMode:0,ctrlKey:false,timeStamp:clock+=gap,target:{closest:()=>null}})
  gesture(240);scrub.update()
  assert.equal(scrub.progress,scrub.targetProgress,'manual input applied without timed backlog')
  const pausedProgress=scrub.progress, pausedCamera=manual.camera.instance.position.clone()
  for(let i=0;i<600;i++)scrub.update()
  assert.equal(scrub.progress,pausedProgress,'release wheel stops camera immediately')
  assert(manual.camera.instance.position.distanceTo(pausedCamera)<1e-10)
  for(let i=0;i<100;i++){gesture(240);scrub.update()}
  assert.equal(scrub.progress,.5,'wheel tail cannot skip first asteroid')
  assert.equal(scrub.transitioning,false,'orbit is enabled at stop')
  gesture(1,300);scrub.update();assert(scrub.progress>.5,'fresh gesture leaves stop')
  for(let i=0;i<100;i++){gesture(-240);scrub.update()}
  assert.equal(scrub.progress,.5,'reverse gesture stops at previous asteroid')
  scrub.onTouchStart({pointerType:'touch',pointerId:1,clientX:0,clientY:0})
  for(let i=1;i<100;i++) {scrub.onTouchMove({pointerType:'touch',pointerId:1,clientX:0,clientY:-i*100});scrub.update()}
  assert.equal(scrub.progress,.7,'one swipe stops at next asteroid')
  scrub.onTouchEnd();scrub.onTouchStart({pointerType:'touch',pointerId:2,clientX:0,clientY:0})
  scrub.onTouchMove({pointerType:'touch',pointerId:2,clientX:0,clientY:-10});scrub.update()
  assert(scrub.progress>.7,'new swipe can depart')
  scrub.select(1)
  for(let i=0;i<3;i++)scrub.update()
  const clickedProgress=scrub.progress
  gesture(-1,300);scrub.update()
  assert(scrub.progress<clickedProgress && clickedProgress-scrub.progress<.001,'wheel interrupts click flight at current position')
  scrub.destroy()
  // Reproduce repeated physical wheel notches without any drag or long pause.
  for (const mode of ['lines', 'chromium']) {
    const { navigation: n } = setup(aspect)
    let stamp = 0
    const notch = direction => {
      n.onWheel({ deltaY: direction * (mode === 'lines' ? 3 : 100),
        deltaMode: mode === 'lines' ? 1 : 0, wheelDeltaY: -direction * 120,
        timeStamp: stamp += 80, ctrlKey: false, target: { closest: () => null } })
      n.update()
    }
    for (const direction of [1, -1]) {
      for (const stop of (direction > 0 ? VISIT_STOPS.slice(1, -1) : VISIT_STOPS.slice(1, -1).reverse())) {
        n.select(stop - direction * .0001, true); n.update()
        notch(direction)
        assert.equal(n.progress, stop, 'arrival consumes the crossing notch')
        assert.equal(n.inputStopHeld, true)
        notch(direction)
        assert.ok(direction * (n.progress - stop) > 0, `${mode}: next notch leaves every asteroid without orbit`)
      }
    }
    n.destroy()
  }
  const { navigation: nav, camera, core } = setup(aspect)
  const route = createJourneyPath(camera)
  assert.equal(route.targets.length, 4)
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
      assert.ok(Math.abs(position.distanceTo(focus) - arrivalDistance(camera, index - 1)) < 1e-8)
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
    assert.ok(camera.focus.distanceTo(index === 4 ? nav.experience.world.instagram.target : core.targets[index - 1]) < 1e-8)
  }
  for (const stop of [...VISIT_STOPS].reverse().slice(1)) { nav.select(stop); settle(); assert.equal(nav.progress, stop) }
  assert.equal(core.fracture, 0)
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
  console.log(JSON.stringify({ aspect, visits: 4, reverseAssembly: true, noAutoplay: true, reducedMotion: true, cameraClearance: clearance }))
}

for (const suffix of ['', '-mobile']) {
  const filename = `planet-route-shards${suffix}`
  const metadata = JSON.parse(fs.readFileSync(path.join(assetRoot, `${filename}.json`)))
  assert.equal(metadata.shards, 3)
  assert.equal(metadata.parts.length, 3)
  assert.equal(metadata.closedManifold, true)
  assert.ok(metadata.volumes.every(volume => volume > 0))
  assert.ok(metadata.minVolume > 0)
  assert.equal(metadata.parts.reduce((sum, part) => sum + part.surfaceTriangles, metadata.remainderTriangles),
    metadata.sourceSurfaceTriangles, 'The plates and dispersing crust exactly cover the original exterior')
  assert.deepEqual(metadata.parts.map(part => part.glyph), ['', 'C', '3'])
  assert(metadata.surfaceShares.slice(0, 3).every(share => share > .10 && share < .18),
    'Each plate is a local patch of the original crust')
  assert(metadata.parts.every(part => part.interiorRelief > metadata.radius * 0.45
    && part.meanInteriorRelief > metadata.radius * 0.15
    && part.thicknessRange[1] < metadata.radius * 1.03)
    && metadata.volumes.every(volume => volume > metadata.radius ** 3 * .48),
    'Every shard has a broad, convex mass of interior rock beneath its crust')
  const bytes = fs.readFileSync(path.join(assetRoot, `${filename}.glb`))
  assert.equal(bytes.toString('utf8', 0, 4), 'glTF')
  assert.equal(bytes.readUInt32LE(8), bytes.length)
  const jsonLength = bytes.readUInt32LE(12)
  const gltf = JSON.parse(bytes.toString('utf8', 20, 20 + jsonLength))
  assert.equal(gltf.meshes[0].primitives.length, 3)
  const plates = gltf.meshes[0].primitives.filter(primitive => !gltf.materials[primitive.material].name.includes('Remainder'))
  const crust = plates.find(primitive => gltf.materials[primitive.material].name.includes('Outer'))
  const ids = new Set()
  const binaryOffset = 28 + jsonLength
  for (const primitive of plates) {
    assert.ok('_FRACTURE_CENTER' in primitive.attributes && '_FRACTURE_AXIS' in primitive.attributes)
    assert.ok('_FRACTURE_VIEW' in primitive.attributes && '_FRACTURE_UP' in primitive.attributes)
    assert.ok(!('_ASTEROID_POSITION' in primitive.attributes) && !('_ASTEROID_NORMAL' in primitive.attributes),
      'Each asset uses one permanent position and normal per vertex')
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
  const parts = metadata.parts.map(({ center: [x, y, z], radius }) =>
    ({ center: new THREE.Vector3(x, z, -y), radius }))
  for (const primitive of plates) {
    const attrs = primitive.attributes
    const positions = readAttribute(attrs.POSITION)
    const fragmentIds = readAttribute(attrs._FRACTURE_PARAMS)
    const views = readAttribute(attrs._FRACTURE_VIEW)
    const primitiveIds = new Set()
    for (let i = 0; i < positions.length; i += 3) {
      const id = Math.round(fragmentIds[i+2])
      primitiveIds.add(id)
      const { center, radius } = parts[id]
      assert(Math.hypot(positions[i]-center.x, positions[i+1]-center.y, positions[i+2]-center.z) <= radius + 1e-5)
      assert(Math.abs(Math.hypot(...views.subarray(i, i+3)) - 1) < 1e-5)
    }
    assert.deepEqual([...primitiveIds].sort(), [0, 1, 2], 'All three pieces have original crust and cut faces')
  }

  assert(!('_SHARD_MARK' in crust.attributes))
  const anchors = readAttribute(crust.attributes._FRACTURE_SIGN)
  const labelData = readAttribute(crust.attributes._FRACTURE_PARAMS)
  for (let i = 0; i < anchors.length; i += 3) {
    const part = metadata.parts[labelData[i+2]]
    for (let c = 0; c < 3; c++) assert(Math.abs(anchors[i+c] - part.signAnchor[c]) < 1e-6)
  }
  const centers = parts.map(part => part.center)
  const sourceRotation = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(
    new THREE.Vector3(-0.22156131, 0.46563625, -3.79563856), new THREE.Vector3(),
    new THREE.Vector3(-0.60443091, 0.78721559, 0.12229037))).invert()
  const origin = centers.reduce((sum, center) => sum.addScaledVector(center, 1 / centers.length), new THREE.Vector3())
  const opened = centers.map(center => center.clone().sub(origin).multiplyScalar(SHARD_OPEN_DISTANCE).add(origin))
  let minimumFlightGap = Infinity
  for (const aspect of [1.6, 390 / 844]) for (let orbit = 0; orbit < 100; orbit++) {
    const { camera, navigation } = setup(aspect)
    camera.orbitQuaternion.setFromEuler(new THREE.Euler(-1.2 + 2.4 * (orbit % 10) / 9, Math.floor(orbit / 10) * Math.PI / 5, 0, 'YXZ'))
    camera.updateCameraTransform()
    const route = createJourneyPath(camera)
    const scale = 1.65 / metadata.radius
    const matrix = new THREE.Matrix4().compose(new THREE.Vector3(), sourceRotation, new THREE.Vector3(scale, scale, scale))
    const inverse = matrix.clone().invert()
    const stops = route.targets.slice(0, 3).map(target => target.clone().applyMatrix4(inverse))
    const exits = route.burstTargets.map(target => target.clone().applyMatrix4(inverse))
    const assigned = assignBurstExits(centers, exits, stops)
    assert.equal(new Set(assigned).size, 3)
    const position = new THREE.Vector3(), focus = position.clone(), up = position.clone()
    for (let i = 56; i <= 100; i++) {
      const p = i / 100
      const { burst, arrangement } = fracturePhases(p)
      const sample = opened.map((center, id) => center.clone()
        .lerp(assigned[id], burst)
        .lerp(stops[id], arrangement))
      for (let a = 0; a < 3; a++) for (let b = a+1; b < 3; b++) {
        const gap = sample[a].distanceTo(sample[b]) - parts[a].radius - parts[b].radius
        minimumFlightGap = Math.min(gap, minimumFlightGap)
      }
      journeyPose(route, p * .38, position, focus, up)
      sample.forEach((center, id) => assert(
        center.applyMatrix4(matrix).distanceTo(position) > parts[id].radius * scale + .10,
        'Flight stays clear of the moving camera'
      ))
    }
    navigation.destroy()
  }
  assert(minimumFlightGap > 0, `Rigid shards have room to tumble: ${minimumFlightGap}`)
  assert.deepEqual([...ids].sort(), [0, 1, 2], 'The asset must contain exactly three fragment IDs')
  console.log(JSON.stringify({ asset: filename, bytes: bytes.length, fragmentIds: [...ids].sort(), closedSolids: true }))
}
for (let i = 0; i <= 1000; i++) {
  const phases = fracturePhases(i / 1000)
  if (phases.separation < 1) assert.equal(phases.turn + phases.burst + phases.arrangement, 0)
  if (phases.burst < 1) assert.equal(phases.arrangement, 0)
}
// Visible flight rotates forward instead of unwinding a hidden earlier spin.
assert.equal(fracturePhases(0).spin,0)
assert.equal(fracturePhases(.78).spin,0)
assert.equal(fracturePhases(1).spin,Math.PI*2)
let previousSpin=0
for(let i=0;i<=1000;i++) {
  const p=i/1000, spin=fracturePhases(p).spin
  assert(spin>=previousSpin,'spin never unwinds during outward travel')
  assert(Number.isFinite(spin));previousSpin=spin
  assert.equal(fracturePhases(1-(1000-i)/1000).spin.toFixed(9),spin.toFixed(9),'reverse uses the same spin pose')
}
const epsilon=1e-5
assert(fracturePhases(.78+epsilon).spin/epsilon<.001,'smooth start of visible tumble')
assert((Math.PI*2-fracturePhases(1-epsilon).spin)/epsilon<.001,'smooth braking at the viewing stop')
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
assert.equal(shader.uniforms.uFissure, uniforms.uFissure)
assert.ok(shader.vertexShader.includes('shardRotate(position - fractureCenter)'))
assert.ok(!shader.vertexShader.includes('asteroidPosition'))
assert.ok(!shader.fragmentShader.includes('uShardVisibility'))
assert.ok(shader.vertexShader.includes('smoothstep(fractureParams.z * 0.10, 1.0, progress)'))
assert.equal(shader.uniforms.uSpin,uniforms.uSpin)
assert.ok(shader.vertexShader.includes('shardPhase(uSpin / 6.28318530718)'))
assert.ok(shader.vertexShader.includes('? 1.0 : (fractureParams.z < 1.5 ? -1.0 : 2.0)'))
assert.ok(shader.fragmentShader.includes('float rockLightness'))
assert.ok(shader.fragmentShader.includes('rockNoise(vRockPosition * 110.0)'))
assert.equal(material.emissive.getHex(),0)
console.log('Three asteroid assets, scroll states, reversal, touch-size framing and shader bindings passed.')

assert.ok(shader.vertexShader.includes('float spinAngle = spinProgress * 6.28318530718 * turns'))
assert.equal(shader.uniforms.uBurst, uniforms.uBurst)
assert.equal(shader.uniforms.uBurstTargets, uniforms.uBurstTargets)
console.log('Explosion leaves desktop/mobile viewport; spinning fragments, reverse scroll and reduced motion passed.')
