import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { buildPlates, createLift, plateTarget } from '../src/Experience/World/RiftPlates.js'
import { createRift } from '../src/Experience/World/RiftSurface.js'

{
  const bytes = readFileSync(new URL('../public/models/planet-runtime.glb', import.meta.url))
  const length = bytes.readUInt32LE(12)
  const gltf = JSON.parse(bytes.toString('utf8',20,20+length))
  const mesh = gltf.meshes[gltf.nodes.find(n => n.name === 'Imported_Planet').mesh].primitives[0]
  function attribute(id, size) {
    const a = gltf.accessors[id], view = gltf.bufferViews[a.bufferView]
    const offset = bytes.byteOffset + 28 + length + (view.byteOffset || 0) + (a.byteOffset || 0)
    const Type = a.componentType === 5126 ? Float32Array : Uint16Array
    return new THREE.BufferAttribute(new Type(bytes.buffer, offset, a.count * size), size)
  }
  const source = new THREE.BufferGeometry()
  source.setIndex(attribute(mesh.indices,1))
  source.setAttribute('position',attribute(mesh.attributes.POSITION,3))
  source.setAttribute('normal',attribute(mesh.attributes.NORMAL,3))
  source.setAttribute('uv',attribute(mesh.attributes.TEXCOORD_0,2))
  source.computeBoundingSphere()
  const body = new THREE.Mesh(source, new THREE.MeshStandardMaterial())
  const rift = createRift(body, new THREE.Quaternion(), new EventTarget())
  const [shell, core] = body.children
  const pose = p => {
    const fragments = rift.setProgress(p)
    assert.ok(shell.visible || fragments, 'continuous crust coverage')
    return [shell.visible, fragments, core.visible, core.scale.x, core.material.uniforms.uRadiance.value]
  }
  const phases = [0, .11, .28, .4, .54, .7, .82, 1]
  const forward = phases.map(pose)
  assert.deepEqual(forward[2].slice(0,3), [true,true,true])
  assert.deepEqual(forward[4].slice(0,3), [false,true,true])
  assert.ok(forward[5][3] < forward[4][3] && forward[5][4] < forward[4][4])
  assert.equal(forward[6][2], false)
  assert.deepEqual(phases.reverse().map(pose), forward.reverse())
  rift.dispose()
  const { geometry, centers } = buildPlates(source, new THREE.Quaternion())
  for (let i=0;i<source.index.count;i++) {
    const j = source.index.getX(i)
    assert.equal(geometry.attributes.uv.getX(i),source.attributes.uv.getX(j))
    assert.equal(geometry.attributes.uv.getY(i),source.attributes.uv.getY(j))
  }
  const { position, plateId, layer } = geometry.attributes
  const index = geometry.index
  assert.equal(centers.length, 246)
  assert.ok(index.count / 3 < (60000))
  const edges = new Map()
  const key = id => [position.getX(id), position.getY(id), position.getZ(id)].map(x => Math.round(x * 1e6)).join(',')
  for (let i = 0; i < index.count; i += 3) {
    const ids = [index.getX(i), index.getX(i+1), index.getX(i+2)]
    assert.ok(ids.every(id => id < position.count && plateId.getX(id) === plateId.getX(ids[0])))
    if (layer.getX(ids[0]) !== 0) continue
    // A closed resting surface has two opposing incidences per edge.
    const keys = ids.map(key)
    for (let j = 0; j < 3; j++) {
      const a = keys[j], b = keys[(j+1)%3]
      if (a === b) continue
      const edge = a < b ? a+'|'+b : b+'|'+a
      edges.set(edge, (edges.get(edge) || 0) + (a < b ? 1 : -1))
    }
  }
  assert.ok([...edges.values()].every(v => v === 0), 'no open seams')
  const quadrants = new Set()
  const idle = createLift(centers, new EventTarget())
  const heights = idle.texture.image.data
  const peaks = new Set()
  for (let frame = 0; frame < 30 * 24; frame++) {
    idle.update(1/30, null, null)
    centers.forEach(({x,y,z}, i) => {
      if (z < .2) return
      const h = heights[4*i+3]
      if (h > .5 && frame < 30 * 12) {
        quadrants.add(Math.sign(x) + ',' + Math.sign(y))
        peaks.add(i)
      }
      if (h < .01) peaks.delete(i)
    })
  }
  assert.equal(quadrants.size, 4, 'automatic lift reaches all four quadrants without input')
  assert.equal(peaks.size, 0, 'raised plates settle back down')
  idle.dispose()
  geometry.dispose()
  console.log(centers.length, 'plates,', index.count / 3, 'triangles')
}

const canvas = new EventTarget()
canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 400, height: 400 })
const pointer = (type, x = 200) => canvas.dispatchEvent(Object.assign(new Event(type), {
  clientX: x, clientY: 200, buttons: 0, pointerId: 1, isPrimary: true, pointerType: 'touch',
}))
const center = new THREE.Vector3(0, 0, 1)
const camera = new THREE.PerspectiveCamera(45, 1, .1, 100)
camera.position.z = 4
const shell = new THREE.Group()
const lift = createLift([center, center.clone().negate()], canvas)
const run = n => {
  for (let i = 0; i < n; i++) lift.update(1/60, camera, shell)
  return lift.texture.image.data[3]
}
assert.equal(plateTarget(center, 0, 0, null), 0)
pointer('pointerdown')
pointer('pointermove', 225)
pointer('pointerup')
assert.equal(run(30), 0, 'a swipe does not trigger a tap')
pointer('pointerdown')
pointer('pointerup')
assert.ok(run(1) < .02, 'gradual start')
assert.ok(run(47) > .7, 'lift at touch point')
assert.equal(lift.texture.image.data[7], 0, 'far side stays still')
assert.ok(run(150) < .01, 'settles after tap')
shell.rotation.y = Math.PI
pointer('pointerdown')
pointer('pointerup')
run(48)
assert.ok(lift.texture.image.data[7] > .7, 'picking follows rotation')
run(120)
const hover = x => canvas.dispatchEvent(Object.assign(new Event('pointermove'), {
  clientX: x, clientY: 200, buttons: 0, pointerType: 'mouse',
}))
hover(160)
run(120)
const still = lift.touchPoint.w
assert(Math.abs(still - .75) < .001)
for (let x = 164; x <= 240; x += 4) { hover(x); run(1) }
assert(lift.touchPoint.w > still + .1)
const { x, y, z } = lift.touchPoint
assert(Math.abs(Math.hypot(x,y,z) - 1) < 1e-7, 'Smoothed contact stays on the sphere')
run(150)
assert(Math.abs(lift.touchPoint.w - still) < .001)
lift.dispose()
console.log('Rift topology, inertia, touch and local picking passed.')

