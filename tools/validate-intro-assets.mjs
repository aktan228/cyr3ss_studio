import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as THREE from 'three'
import FlightScenery from '../src/Experience/World/FlightScenery.js'
import { flightPose, FLIGHT_DURATION, LANDING_ROCK_CROSSING } from '../src/Experience/World/FlightPath.js'

const root = new URL('../public/models/intro/', import.meta.url)
const manifest = JSON.parse(await readFile(new URL('manifest.json', root)))
assert.equal(manifest.belt.length, 200, 'retain the author’s actual particle layout')
assert.equal(manifest.sourceBeltCount, 200)
assert.equal(manifest.credit.author, 'spacehead')
let totalBytes = 0
const types = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array }
const sizes = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }
async function load(file) {
  const bytes = await readFile(new URL(file, root))
  totalBytes += bytes.length
  assert.equal(bytes.toString('utf8', 0, 4), 'glTF')
  assert.equal(bytes.readUInt32LE(8), bytes.length)
  const n = bytes.readUInt32LE(12)
  const doc = JSON.parse(bytes.toString('utf8', 20, 20 + n))
  const bin = bytes.subarray(28 + n)
  assert.equal(doc.meshes.length, 1)
  assert.equal(doc.meshes[0].primitives.length, 1, 'one draw per prototype')
  assert.equal(doc.materials.length, 1)
  assert(doc.images.every(image => image.bufferView != null && !image.uri), 'self-contained images')
  assert(doc.buffers.every(buffer => !buffer.uri))
  const p = doc.meshes[0].primitives[0]
  assert(p.attributes.NORMAL != null && p.attributes.TEXCOORD_0 != null)
  assert(doc.materials[0].pbrMetallicRoughness.baseColorTexture)
  if (file.startsWith('asteroid-') || file === 'belt-planet.glb') assert(doc.materials[0].normalTexture)
  const read = index => {
    const a = doc.accessors[index], view = doc.bufferViews[a.bufferView], Type = types[a.componentType]
    assert(!view.byteStride, 'export uses packed attributes')
    return new Type(bin.buffer.slice(bin.byteOffset + (view.byteOffset ?? 0) + (a.byteOffset ?? 0),
      bin.byteOffset + (view.byteOffset ?? 0) + (a.byteOffset ?? 0) + a.count * sizes[a.type] * Type.BYTES_PER_ELEMENT))
  }
  const geometry = new THREE.BufferGeometry()
  for (const [key, name] of [['POSITION', 'position'], ['NORMAL', 'normal'], ['TEXCOORD_0', 'uv']]) {
    geometry.setAttribute(name, new THREE.BufferAttribute(read(p.attributes[key]), sizes[doc.accessors[p.attributes[key]].type]))
  }
  geometry.setIndex(new THREE.BufferAttribute(read(p.indices), 1))
  geometry.computeBoundingSphere()
  geometry.computeBoundingBox()
  assert(geometry.boundingSphere.radius <= 1.01, 'normalized asset radius')
  assert(geometry.boundingBox.getCenter(new THREE.Vector3()).length() < .02, 'centered pivot')
  const triangles = geometry.index.count / 3
  assert(triangles <= (file.startsWith('asteroid-') ? 2200 : file === 'belt-rock.glb' ? 220 : 4000))
  const material = new THREE.MeshStandardMaterial({map: new THREE.Texture(), normalMap: new THREE.Texture()})
  return new THREE.Mesh(geometry, material)
}

const files = ['asteroid-1a.glb','asteroid-1e.glb','asteroid-2a.glb','belt-planet.glb','belt-rock.glb']
for (const width of [1440, 390]) {
  const prototypes = await Promise.all(files.map(load))
  const scene = new THREE.Scene()
  const e = { scene, camera: { homeQuaternion: new THREE.Quaternion() }, sizes: { width },
    world: { environment: { introLight: new THREE.DirectionalLight() } } }
  const scenery = new FlightScenery(e)
  scenery.installAssets(prototypes, manifest, width < 768)
  assert.equal(scenery.rocks.length, 3, 'all downloaded silhouettes used')
  assert.equal(scenery.rocks.reduce((sum, field) => sum + field.count, 0), width < 768 ? 32 : 60)
  assert.equal(scenery.belt.count, width < 768 ? 100 : 200)
  assert(!scenery.root.children.some(mesh => mesh.geometry?.type === 'RingGeometry'), 'no old smooth ring')
  const first = new THREE.Matrix4()
  scenery.belt.getMatrixAt(0, first)
  assert(first.elements.every((v,i) => Math.abs(v-manifest.belt[0][i]) < 1e-5))
  assert(prototypes.every(mesh => mesh.material.metalness === 0))
  scenery.root.updateMatrixWorld(true)
  const fromPlanet = new THREE.Vector3()
  let shadowed = 0
  for (let i = 0; i < scenery.belt.count; i++) {
    scenery.belt.getMatrixAt(i, first)
    fromPlanet.setFromMatrixPosition(first).applyMatrix4(scenery.belt.matrixWorld).sub(scenery.beltCenter)
    const alongSun = fromPlanet.dot(scenery.sunDirection)
    if (alongSun < -1 && fromPlanet.addScaledVector(scenery.sunDirection, -alongSun).length() < 2.5) shadowed++
  }
  assert(shadowed > 0 && shadowed < scenery.belt.count / 4, 'planet shadow reaches a limited section of the belt')
  // Camera must never enter an asteroid or the imported planet during the flight.
  const position = new THREE.Vector3(), rotation = new THREE.Euler(), matrix = new THREE.Matrix4()
  const sphere = new THREE.Sphere(), center = new THREE.Vector3()
  let clearance = Infinity
  for (let time = 0; time <= FLIGHT_DURATION; time += .04) {
    const distance = width < 768 ? 14 : 6
    const pose = flightPose(time, distance, position, rotation, width < 768)
    scenery.update(time, pose.rush, pose.fade, distance)
    scenery.root.updateMatrixWorld(true)
    for (const field of [...scenery.rocks, scenery.belt]) {
      for (let i = 0; i < field.count; i++) {
        field.getMatrixAt(i, matrix)
        matrix.premultiply(field.matrixWorld)
        sphere.copy(field.geometry.boundingSphere).applyMatrix4(matrix)
        clearance = Math.min(clearance, position.distanceTo(sphere.center) - sphere.radius)
      }
    }
    scenery.planetSurface.getWorldPosition(center)
    clearance = Math.min(clearance, position.distanceTo(center) - 3.1)
  }
  assert(clearance > 1, `flight clearance ${clearance}`)

  const viewports = width < 768 ? [[390, 844], [320, 568]] : [[1440, 900], [844, 390]]
  const ray = new THREE.Raycaster()
  const target = new THREE.Vector3()
  for (const [viewportWidth, height] of viewports) {
    const aspect = viewportWidth / height
    const mobile = viewportWidth < 768
    const framing = viewportWidth < 1024 ? 0.62 : 0.47
    const homeDistance = 1.65 / (Math.tan(Math.PI / 8) * Math.min(1, aspect) * framing)
    const rock = scenery.landingRock
    for (let time = 0; time <= FLIGHT_DURATION; time += .01) {
      const pose = flightPose(time, homeDistance, position, rotation, mobile, aspect)
      scenery.update(time, pose.rush, pose.fade, homeDistance)
      if (!rock.visible) continue
      rock.updateWorldMatrix(true, false)
      sphere.copy(rock.geometry.boundingSphere).applyMatrix4(rock.matrixWorld)
      assert(position.distanceTo(sphere.center) > sphere.radius + .1, 'camera clears the foreground asteroid')
    }
    for (const [time, occluded] of [[LANDING_ROCK_CROSSING, true], [LANDING_ROCK_CROSSING + 0.29, false]]) {
      const pose = flightPose(time, homeDistance, position, rotation, mobile, aspect)
      scenery.update(time, pose.rush, pose.fade, homeDistance)
      rock.updateWorldMatrix(true, false)
      for (const [x, y] of [[0, 0], [1.65, 0], [-1.65, 0], [0, 1.65], [0, -1.65]]) {
        target.set(x, y, 0).applyEuler(rotation)
        ray.set(position, target.sub(position).normalize())
        assert.equal(ray.intersectObject(rock).some(hit => hit.distance < position.length()), occluded,
          'the foreground rock masks C3 before the camera clears its edge')
      }
    }
  }
  const watched = [...scenery.resources]
  const disposed = new Set()
  watched.forEach(resource => resource.addEventListener('dispose', () => disposed.add(resource)))
  scenery.destroy()
  assert.equal(scenery.resources.size, 0)
  assert.equal(scene.children.length, 0)
  assert.equal(disposed.size, watched.length, 'geometries, materials, maps, instance buffers released')
  console.log(`${width}px: 3 silhouettes, authored belt, PBR maps, ${clearance.toFixed(2)} minimum clearance, disposal passed`)
}
assert(totalBytes / 2 < 5_000_000, 'total intro payload below 5 MB')
console.log(`Intro GLB payload: ${(totalBytes / 2 / 1e6).toFixed(2)} MB; geometry, textures and scene budgets passed`)
