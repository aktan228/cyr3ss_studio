import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { createJourneyPath, journeyPose, PATH_STOPS } from '../src/Experience/JourneyPath.js'
import JourneyFlight from '../src/Experience/JourneyFlight.js'
import { buildShardOutlines, shardProfile } from '../src/Experience/World/ShardOutline.js'
import TransitDebris from '../src/Experience/World/TransitDebris.js'

// Compare analytic normal correction with a numerical tangent derivative.
const direction = new THREE.Vector3(), gradient = new THREE.Vector3(), tmp = new THREE.Vector3()
const centers = [], frames = [], surfaces = []
for (let id = 0; id < 3; id++) {
  for (let i = 0; i < 512; i++) {
    direction.setFromSphericalCoords(1, Math.acos((i + .5) / 256 - 1), 2.39996 * i)
    const delta = shardProfile(id, direction, gradient)
    assert(Math.abs(delta) < .09)
    assert(Math.abs(gradient.dot(direction)) < 1e-8)
    const tangent = new THREE.Vector3(0, 1, 0).cross(direction).normalize()
    const at = h => shardProfile(id, direction.clone().addScaledVector(tangent, h).normalize(), tmp)
    assert(Math.abs((at(.001) - at(-.001)) / .002 - gradient.dot(tangent)) < .00001)
  }
  centers.push(new THREE.Vector3(id, -id, .5))
  frames.push(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), id * .7))
  const geometry = new THREE.IcosahedronGeometry(1, 1).translate(id, -id, .5)
  const params = new THREE.Float32BufferAttribute(new Float32Array(geometry.attributes.position.count * 3), 3)
  for (let i = 0; i < params.count; i++) params.setZ(i, id)
  geometry.setAttribute('fractureParams', params)
  surfaces.push({ geometry })
}
const outlines = buildShardOutlines(surfaces, centers, frames)
for (const [id, { geometry }] of surfaces.entries()) {
  const { position, shardRelief } = geometry.attributes
  const points = []
  for (let i = 0; i < position.count; i++) {
    points.push(new THREE.Vector3().fromBufferAttribute(position, i).sub(centers[id])
      .multiplyScalar(1 + shardRelief.getW(i)))
  }
  for (const p of outlines[id].offsets) assert(points.some(q => q.distanceTo(p) < 1e-6))
  geometry.dispose()
}

// Shared vertices of the real exterior and interior must remain welded.
for (const variant of ['', '-mobile']) {
  const file = new URL('../public/models/planet-route-shards' + variant + '.glb', import.meta.url)
  const bytes = await readFile(file)
  const { scene } = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '')
  const pieces = [], pivots = [], rotations = []
  scene.traverse(mesh => {
    if (!mesh.isMesh || mesh.material.name.includes('Remainder')) return
    pieces.push(mesh)
    const a = mesh.geometry.attributes
    mesh.geometry.setAttribute('fractureParams', a._fracture_params)
    for (let i = 0; i < a.position.count; i++) {
      const id = a.fractureParams.getZ(i)
      if (pivots[id]) continue
      pivots[id] = new THREE.Vector3().fromBufferAttribute(a._fracture_center, i)
      const view = new THREE.Vector3().fromBufferAttribute(a._fracture_view, i)
      const up = new THREE.Vector3().fromBufferAttribute(a._fracture_up, i)
      rotations[id] = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(view, new THREE.Vector3(), up)).invert()
    }
  })
  assert.equal(pieces.length, 2)
  const hulls = buildShardOutlines(pieces, pivots, rotations)
  assert.equal(hulls.length, 3)
  const exterior = new Map()
  let shared = 0
  for (const [side, mesh] of pieces.entries()) {
    const { position, shardRelief, fractureParams } = mesh.geometry.attributes
    assert(shardRelief.array.every(Number.isFinite))
    for (let i = 0; i < position.count; i++) {
      const key = [fractureParams.getZ(i), position.getX(i), position.getY(i), position.getZ(i)].join('/')
      if (!side) exterior.set(key, shardRelief.getW(i))
      else if (exterior.has(key)) {
        assert.equal(shardRelief.getW(i), exterior.get(key))
        shared++
      }
    }
  }
  assert(shared > 100)
  console.log(file.pathname.split('/').at(-1), { shared })
}

for (const aspect of [.46, 1.6, 2.4]) {
  const camera = new THREE.PerspectiveCamera(45, aspect, .1, 600)
  camera.position.z = aspect < 1 ? 14 : 8.5
  const focus = new THREE.Vector3(), flight = new JourneyFlight()
  const route = createJourneyPath({ instance: camera, distance: camera.position.z, focus })
  for (const leg of [1, 2]) {
    const seconds = route.travelTimes[leg + 1] - route.travelTimes[leg]
    const poses = []
    let peak = 0
    for (let frame = 0; frame <= 1200; frame++) {
      const index = 600 - Math.abs(frame - 600)
      const p = THREE.MathUtils.lerp(PATH_STOPS[leg + 1], PATH_STOPS[leg + 2], index / 600)
      journeyPose(route, p, camera.position, focus, camera.up)
      camera.lookAt(focus)
      flight.apply(route, p, camera)
      if (frame <= 600) {
        if (frame) peak = Math.max(peak, THREE.MathUtils.radToDeg(camera.quaternion.angleTo(poses.at(-1))) * 600 / seconds)
        poses.push(camera.quaternion.clone())
      } else assert(camera.quaternion.angleTo(poses[index]) < 1e-7)
      for (const target of route.targets) assert(camera.position.distanceTo(target) > 2.8)
    }
    assert(peak < (leg === 1 ? 60 : 68), String(peak))
    console.log({ aspect, leg, peak })
  }
  const navigation = { route, targetProgress: 1, reducedMotion: { matches: false } }
  const scene = new THREE.Scene()
  const debris = new TransitDebris({ scene, navigation })
  const buffers = []
  for (const p of [.34, .6, .75, .85]) {
    navigation.progress = p
    debris.update()
    assert(debris.mesh.visible && debris.mesh.count === (aspect < .85 ? 64 : 112))
    assert(debris.mesh.instanceMatrix.array.every(Number.isFinite))
    buffers.push(debris.mesh.instanceMatrix.array.slice())
  }
  navigation.targetProgress = 0
  for (const p of [.85, .75, .6, .34]) {
    navigation.progress = p
    debris.update()
    assert.deepEqual(debris.mesh.instanceMatrix.array, buffers.pop())
  }
  navigation.reducedMotion.matches = true
  debris.update()
  assert(!debris.mesh.visible)
  debris.destroy()
  assert.equal(scene.children.length, 0)
}
