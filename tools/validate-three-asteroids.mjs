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
const { createFloatingGlyph } = await load('src/Experience/World/HomeSign.js')
const { seatShardSign } = await load('src/Experience/World/ShardSign.js')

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
  const { navigation: input } = setup(aspect)
  let stamp = 0
  const wheel = (deltaY, gap = 16, deltaMode = 0, wheelDeltaY) => input.onWheel({
    deltaY, deltaMode, wheelDeltaY, ctrlKey: false, timeStamp: stamp += gap, target: { closest: () => null },
  })
  const arrive = stop => {
    let frames = 0
    for (; frames < 600 && input.transitioning; frames++) input.update()
    assert.equal(input.progress, stop)
    assert.equal(input.transitioning, false)
    return frames
  }
  // 1. Gentle single wheel notch uses minimum scroll speed (1.65) and lands on .5.
  wheel(3, 300, 1)
  assert.equal(input.targetProgress, .5, 'Single wheel notch targets Asteroid 1 (.5)')
  assert.equal(input.flightSpeedScale, 1.65, 'Gentle scroll uses minimum scroll speed floor')
  // 2. Early mid-flight same-direction scroll boosts speed without skipping .5.
  wheel(120, 40, 0, -120)
  wheel(45, 16)
  assert.equal(input.targetProgress, .5, 'Early mid-flight downward input does not skip Asteroid 1')
  assert(input.flightSpeedScale > 1.65, 'Fast/strong scroll boosts speed above the 1.65 floor')
  const fastScrollFrames = arrive(.5)

  // Compare scroll speed against slower rail-button navigation (.5 -> 0).
  input.select(0)
  const buttonFrames = arrive(0)
  assert(fastScrollFrames < buttonFrames, 'Scroll flight is faster than rail-button flight')

  // Verify fast scroll completes in strictly fewer frames than gentle scroll.
  wheel(3, 300, 1)
  const gentleScrollFrames = arrive(.5)
  assert(fastScrollFrames < gentleScrollFrames, 'Stronger scroll completes leg faster than gentle scroll')

  // 3. Decaying trackpad tail after arriving stays parked; fresh notch continues to .7.
  wheel(10, 16)
  assert.equal(input.targetProgress, .5, 'Decaying trackpad tail does not advance past stop')
  wheel(3, 300, 1)
  assert.equal(input.targetProgress, .7, 'Fresh notch advances from Asteroid 1 to Asteroid 2')

  // Seamless flow-through: a fresh scroll inside the final 22% of (.5 -> .7) continues to .8 without stopping.
  while (input.progress < .665 && input.transitioning) input.update()
  assert(input.transitioning && input.progress >= .66, 'Still approaching .7 inside final 22%')
  wheel(3, 300, 1)
  assert.equal(input.targetProgress, .8, 'Fresh scroll inside final 22% flows seamlessly into Asteroid 3 (.8)')
  arrive(.8)

  // Return to .5 for mid-flight reverse test.
  input.select(.5)
  arrive(.5)
  wheel(3, 300, 1)

  // 4. Mid-flight reverse scroll immediately retargets .5 with zero queue/delay.
  for (let i = 0; i < 10; i++) input.update()
  const midFlight = input.progress
  assert(midFlight > .5 && midFlight < .7)
  wheel(-18, 16)
  assert.equal(input.targetProgress, .5, 'Reverse scroll immediately drops forward travel and targets .5')
  arrive(.5)

  // 5. Touch vertical swipe moves stop-to-stop, opposite swipe reverses immediately, horizontal drag orbits.
  input.onTouchStart({ pointerType: 'touch', pointerId: 1, clientX: 0, clientY: 300 })
  input.onTouchMove({ pointerType: 'touch', pointerId: 1, clientX: 0, clientY: 260 })
  assert.equal(input.targetProgress, .7, 'Upward swipe targets next stop (.7)')
  for (let i = 0; i < 8; i++) input.update()
  input.onTouchMove({ pointerType: 'touch', pointerId: 1, clientX: 0, clientY: 305 })
  assert.equal(input.targetProgress, .5, 'Opposite swipe reverses immediately without releasing touch')
  input.onTouchEnd()
  arrive(.5)

  input.onTouchStart({ pointerType: 'touch', pointerId: 2, clientX: 0, clientY: 100 })
  const paused = input.progress
  let horizontalRotation = 0
  input.experience.camera.applyOrbitRotation = dx => { horizontalRotation += dx }
  input.onTouchMove({ pointerType: 'touch', pointerId: 2, clientX: 28, clientY: 101 })
  assert(horizontalRotation < 0, 'horizontal drag rotates the view')
  assert.equal(input.targetProgress, paused, 'horizontal inspection does not scroll')
  input.onTouchEnd()

  // 6. Step-by-step reverse scroll from 1 through [.8, .7, .5, 0].
  input.select(1)
  arrive(1)
  for (const stop of [.8, .7, .5, 0]) {
    wheel(-3, 300, 1)
    assert.equal(input.targetProgress, stop)
    arrive(stop)
  }
  input.destroy()
  const { navigation: impact, camera: impactCamera } = setup(aspect)
  const lighting = {}
  impact.experience.world.nebula.setReveal = value => { lighting.nebula = value }
  impact.experience.world.stars.setReveal = value => { lighting.stars = value }
  const scrubTo = progress => {
    impact.select(progress, true)
    impact.update()
  }
  scrubTo(0.15)
  assert(lighting.nebula < lighting.stars && lighting.stars < 1, 'space dims before the break')
  scrubTo(0.18)
  const routePosition = impactCamera.instance.position.clone()
  impact.applyBurstCamera()
  assert(impact.burstImpact > 0 && impactCamera.instance.position.distanceTo(routePosition) > 0.1)
  impact.restoreBurstCamera()
  assert(impactCamera.instance.position.distanceTo(routePosition) < 1e-9, 'the impulse leaves the route pose intact')
  for (let i = 0; i < 16; i++) {
    impact.applyBurstCamera()
    impact.restoreBurstCamera()
  }
  assert.equal(impact.burstImpact, 0, 'the impulse ends even with scroll paused')
  scrubTo(0.17)
  scrubTo(0.18)
  impact.applyBurstCamera()
  assert.equal(impact.burstImpact, 0, 'small changes around the split do not retrigger the impulse')
  scrubTo(0.1)
  scrubTo(0.18)
  impact.applyBurstCamera()
  assert(impact.burstImpact > 0, 'rewinding before the charge rearms the impulse')
  impact.restoreBurstCamera()
  impact.reducedMotion.matches = true
  scrubTo(0.17)
  impact.applyBurstCamera()
  assert.equal(impact.burstImpact, 0)
  assert.deepEqual(lighting, { nebula: 1, stars: 1 })
  impact.destroy()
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
    assert.ok(position.distanceTo(route.positions[index]) > 0.5, 'The camera is already moving during the turn')
    const gaze = focus.clone().sub(position)
    const startGaze = route.focuses[index].clone().sub(route.positions[index])
    assert.ok(gaze.angleTo(startGaze) > 0.015, 'Viewing direction turns on departure')
    journeyPose(route, (start + end) / 2, position, focus, new THREE.Vector3())
    const chord = new THREE.Line3(route.positions[index], route.positions[index + 1])
    assert(position.distanceTo(chord.closestPointToPoint(position, true, new THREE.Vector3())) > 2,
      'The middle of the flight follows a broad arc')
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
  const views = readAttribute(crust.attributes._FRACTURE_VIEW)
  const ups = readAttribute(crust.attributes._FRACTURE_UP)
  for (const id of [1, 2]) {
    const first = labelData.findIndex((value, index) => index % 3 === 2 && value === id) - 2
    const direction = new THREE.Vector3().fromArray(views, first)
    const frame = new THREE.Matrix4().lookAt(direction, new THREE.Vector3(), new THREE.Vector3().fromArray(ups, first))
    const surfaces = plates.map(primitive => {
      const geometry = new THREE.BufferGeometry()
      const params = readAttribute(primitive.attributes._FRACTURE_PARAMS)
      geometry.setAttribute('position', new THREE.BufferAttribute(readAttribute(primitive.attributes.POSITION), 3))
      geometry.setAttribute('fractureParams', new THREE.BufferAttribute(params, 3))
      const accessor = gltf.accessors[primitive.indices], view = gltf.bufferViews[accessor.bufferView]
      assert.equal(accessor.componentType, 5123)
      const offset = binaryOffset + (view.byteOffset || 0) + (accessor.byteOffset || 0)
      const indices = []
      for (let i = 0; i < accessor.count; i += 3) {
        const first = bytes.readUInt16LE(offset + i * 2)
        if (params[first * 3 + 2] === id) {
          indices.push(first, bytes.readUInt16LE(offset + (i + 1) * 2), bytes.readUInt16LE(offset + (i + 2) * 2))
        }
      }
      geometry.setIndex(indices)
      const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial())
      const exterior = primitive === crust
      mesh.userData.crust = exterior
      return { geometry, mesh, crust: exterior }
    })
    const { mesh: glyph } = createFloatingGlyph(id - 1)
    assert(seatShardSign(glyph.geometry, surfaces, id, frame), 'The entire sign fits on the visible exterior ' + id + suffix)
    const positions = glyph.geometry.attributes.position
    const ray = new THREE.Raycaster()
    const viewDirection = direction.clone().negate()
    const meshes = surfaces.map(surface => surface.mesh)
    let minGap = Infinity, maxGap = -Infinity
    for (let i = 0; i < positions.count; i += Math.ceil(positions.count / 120)) {
      const point = new THREE.Vector3().fromBufferAttribute(positions, i)
      ray.set(point.clone().addScaledVector(direction, 2), viewDirection)
      const [hit] = ray.intersectObjects(meshes)
      assert(hit?.object.userData.crust, 'Looking through the sign reaches the exterior before any cut face')
      const gap = point.clone().sub(hit.point).dot(direction)
      minGap = Math.min(minGap, gap)
      maxGap = Math.max(maxGap, gap)
    }
    assert(minGap > -0.003 && minGap < 0.025, 'The solid sign sits just above the crust without intersecting it')
    assert(maxGap - minGap > 0.045, 'The oblique sign shows its depth above the crust')
    const glyphLocal = glyph.geometry.clone().applyMatrix4(frame.clone().invert()).rotateY(THREE.MathUtils.degToRad(34))
    glyphLocal.computeBoundingBox()
    const size = glyphLocal.boundingBox.getSize(new THREE.Vector3())
    assert(size.z / size.y > 0.21, 'The sign retains a thick rigid extrusion')
    glyphLocal.dispose()
    for (const mesh of meshes) {
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
    glyph.geometry.dispose()
    glyph.material.forEach(material => material.dispose())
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
    for (let i = 38; i <= 100; i++) {
      const p = i / 100
      const { burst } = fracturePhases(p)
      const inv = 1 - burst
      const sample = centers.map((center, id) => center.clone()
        .multiplyScalar(inv * inv)
        .addScaledVector(assigned[id], 2 * inv * burst)
        .addScaledVector(stops[id], burst * burst))
      if (i >= 54) {
        for (let a = 0; a < 3; a++) for (let b = a+1; b < 3; b++) {
          const gap = sample[a].distanceTo(sample[b]) - parts[a].radius - parts[b].radius
          minimumFlightGap = Math.min(gap, minimumFlightGap)
        }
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
  if (i / 1000 <= 0.38) assert.equal(phases.burst, 0)
  if (i / 1000 <= 0.44) assert.equal(phases.spin, 0)
}
// Visible flight rotates forward instead of unwinding a hidden earlier spin.
assert.equal(fracturePhases(0).spin,0)
assert.equal(fracturePhases(.44).spin,0)
assert.equal(fracturePhases(1).spin,Math.PI*2)
let previousSpin=0
for(let i=0;i<=1000;i++) {
  const p=i/1000, spin=fracturePhases(p).spin
  assert(spin>=previousSpin,'spin never unwinds during outward travel')
  assert(Number.isFinite(spin));previousSpin=spin
  assert.equal(fracturePhases(1-(1000-i)/1000).spin.toFixed(9),spin.toFixed(9),'reverse uses the same spin pose')
}
const epsilon=1e-5
assert(fracturePhases(.44+epsilon).spin/epsilon<.001,'smooth start of visible tumble')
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
assert.ok(shader.vertexShader.includes('invArc * invArc * fissureCenter + 2.0 * invArc * arcT * burstTarget + arcT * arcT * target'))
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

// Portal loop state-machine tests (Instagram ⇄ HOME)
for (const aspect of [1440 / 900, 390 / 844]) {
  const { navigation: nav, camera, core } = setup(aspect)
  const ig = {
    logoYaw: 0,
    targetLogoYaw: 0,
    yawVelocity: 0,
    drag: null,
    setTarget(target) { this.target = target.clone() },
  }
  nav.experience.world.instagram = ig
  let stamp = 0
  const wheel = (deltaY, gap = 300, deltaMode = 1) => nav.onWheel({
    deltaY, deltaMode, ctrlKey: false, timeStamp: stamp += gap, target: { closest: () => null },
  })
  const settleNormal = () => { for (let i = 0; i < 1500 && nav.transitioning; i++) nav.update() }
  const settlePortal = (onFrame) => {
    for (let i = 0; i < 600 && nav.portal.active; i++) {
      nav.update()
      if (onFrame) onFrame(nav)
    }
    assert.equal(nav.portal.active, false, 'Portal transition must complete')
  }

  // 1. Locked on initial load at HOME: scrolling UP must NOT trigger portal.
  assert.equal(nav.portalUnlocked, false)
  assert.equal(nav.planetAssembled, true)
  wheel(-3)
  assert.equal(nav.portal.active, false, 'Portal stays locked on initial load at HOME')
  assert.equal(nav.progress, 0)

  // 2. Reaching Instagram (1) unlocks portal and marks planetAssembled=false.
  nav.select(1)
  settleNormal()
  assert.equal(nav.progress, 1)
  assert.equal(nav.portalUnlocked, true, 'Reaching Instagram unlocks the portal')
  assert.equal(nav.planetAssembled, false, 'Departing HOME marks planet unassembled')

  // 3. Rotated logoYaw=2.4 aligns shortest path to Math.PI; reassemble=true lands HOME intact with fov=45.
  ig.logoYaw = 2.4
  ig.targetLogoYaw = 2.4
  ig.yawVelocity = 1.5
  wheel(3)
  assert.equal(nav.portal.active, true, 'Scroll down at Instagram enters forward portal')
  assert.equal(nav.portal.target, 1)
  assert.equal(nav.portal.reassemble, true, 'First loop through ring reassembles planet')
  assert.equal(nav.portal.startYaw, 2.4)
  assert.equal(nav.portal.targetYaw, Math.PI, 'Shortest-path alignment picks PI over 0 for yaw=2.4')
  assert.equal(ig.yawVelocity, 0)
  let sawReassembly = false
  let maxFov = 45
  settlePortal(n => {
    maxFov = Math.max(maxFov, camera.instance.fov)
    if (n.portal.t >= 0.55 && core.fracture > 0 && core.fracture < 1) sawReassembly = true
  })
  assert(sawReassembly, 'Forward portal after asteroids smoothly reassembles planet (0 < fracture < 1)')
  assert(maxFov > 45, 'Warp pulse widens FOV briefly mid-portal')
  assert.equal(nav.progress, 0)
  assert.equal(nav.planetAssembled, true)
  assert.equal(core.fracture, 0)
  assert.equal(core.group.visible, true)
  assert.equal(camera.instance.fov, 45, 'FOV returns to Config.camera.fov after portal')

  // 4. Reverse portal HOME -> IG keeps fracture=0 throughout and lands with planetAssembled=true.
  wheel(-3)
  assert.equal(nav.portal.active, true, 'Scroll up at HOME enters reverse portal once unlocked')
  assert.equal(nav.portal.target, 0)
  assert.equal(nav.portal.reassemble, false)
  settlePortal(() => {
    assert.equal(core.fracture, 0, 'Reverse portal keeps planet intact with fracture=0')
  })
  assert.equal(nav.progress, 1)
  assert.equal(nav.planetAssembled, true)
  assert.equal(core.fracture, 0)
  assert.equal(core.group.visible, false)

  // 5. Forward portal IG -> HOME while planetAssembled=true has reassemble=false and fracture=0 throughout.
  wheel(3)
  assert.equal(nav.portal.active, true)
  assert.equal(nav.portal.reassemble, false, 'Assembled loop must NOT replay reassembly animation')
  settlePortal(() => {
    assert.equal(core.fracture, 0, 'Intact planet never fractures during assembled IG -> HOME portal')
  })
  assert.equal(nav.progress, 0)
  assert.equal(nav.planetAssembled, true)
  assert.equal(core.fracture, 0)

  // 6. Reverse portal back to IG, then scroll UP to 0.8 immediately sets planetAssembled=false, fracture=1.
  wheel(-3)
  settlePortal()
  assert.equal(nav.progress, 1)
  assert.equal(nav.planetAssembled, true)
  wheel(-3)
  assert.equal(nav.targetProgress, 0.8)
  assert.equal(nav.planetAssembled, false, 'Leaving Instagram for Asteroid 3 clears planetAssembled')
  assert.equal(core.group.visible, true)
  assert.equal(core.fracture, 1, 'Fracture immediately snaps to 1 so asteroids are cleanly shown')
  settleNormal()
  assert.equal(nav.progress, 0.8)

  // 7. Mid-portal reversal flips portal.target immediately with zero delay/queue and lands cleanly.
  nav.select(1)
  settleNormal()
  wheel(3)
  assert.equal(nav.portal.active, true)
  assert.equal(nav.portal.target, 1)
  for (let i = 0; i < 12; i++) nav.update()
  assert(nav.portal.t > 0 && nav.portal.t < 1, 'Mid-portal before reversal')
  wheel(-3, 16)
  assert.equal(nav.portal.target, 0, 'Opposite scroll mid-portal flips target immediately')
  settlePortal()
  assert.equal(nav.progress, 1)
  assert.equal(nav.planetAssembled, false)
  assert.equal(core.group.visible, true)
  assert.equal(core.fracture, 1)

  nav.destroy()
}
console.log('Instagram-ring bidirectional portal loop state machine passed.')
