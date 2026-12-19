import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as THREE from 'three'
import FlightScenery, { INTRO_PLANET_PLACEMENTS } from '../src/Experience/World/FlightScenery.js'
import { flightPose, FLIGHT_DURATION, LENS_TRAVEL, RINGED_PLANET_VIEW_TIME } from '../src/Experience/World/FlightPath.js'
assert.deepEqual(INTRO_PLANET_PLACEMENTS.map(([name, index]) => [name, index]), [
  ['Tatooine', 5], ['Commerce', 7], ['Mercury', 6], ['Ice Planet Blink', 8],
])
assert.ok(INTRO_PLANET_PLACEMENTS.every((p,i,a) => !i || p[5] < a[i-1][5]), 'planets follow flight direction')
assert.deepEqual(INTRO_PLANET_PLACEMENTS.map(p => [p[5], p[6]]), [[330, 10.5], [245, 10], [145, 9], [90, 8]])
for (const name of ['tatooine','planet_mercury','planet_commerce','ice_planet_blink']) {
  const b=fs.readFileSync(new URL(`../public/models/intro/${name}.glb`,import.meta.url))
  const j=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)))
  assert.equal(j.meshes.length,1);assert.equal(j.materials.length,1)
  assert.ok(j.images.every(image=>image.bufferView!==undefined),'textures embedded')
  const p=j.meshes[0].primitives[0]
  assert.ok(p.attributes.TEXCOORD_0!==undefined && p.attributes.NORMAL!==undefined)
  assert.ok(j.accessors[p.indices].count/3<=8000)
  assert.ok(b.length<2500000)
  console.log(name, b.length,'bytes: embedded maps / UV / geometry budget passed')
}

// Exercise the real responsive layout, both instance budgets, and a rotation
// after load. The separate asset validator verifies normalized GLB geometry.
const manifest = JSON.parse(fs.readFileSync(new URL('../public/models/intro/manifest.json', import.meta.url)))
const matrix = new THREE.Matrix4(), clip = new THREE.Matrix4(), center = new THREE.Vector3()
const frustum = new THREE.Frustum()
for (const mobile of [false, true]) {
  const camera = new THREE.PerspectiveCamera(45, 1, .1, 600)
  const scenery = new FlightScenery({
    camera: { instance: camera, homeQuaternion: new THREE.Quaternion() },
    sizes: { width: mobile ? 390 : 1440 }, scene: new THREE.Scene(),
    world: { environment: { introLight: new THREE.DirectionalLight() } },
  })
  scenery.planets = INTRO_PLANET_PLACEMENTS.map(() => new THREE.Group())
  const prototypes = Array.from({ length: 5 }, () => new THREE.Mesh(
    new THREE.SphereGeometry(1, 8, 8), new THREE.MeshStandardMaterial()))
  scenery.installAssets(prototypes, manifest, mobile)
  let clearance = Infinity, closestRock = Infinity, beltClearance = Infinity
  const layouts = [.36, .43, 390 / 844, 320 / 568, .75, .94, 1, 1.14, 1.3, 1.4, 1.6, 16 / 9, 2.39, 32 / 9]
  for (const aspect of layouts) {
    camera.aspect = aspect
    scenery.update(0, 0, 1)
    const planets = scenery.planets.map(planet => ({
      center: planet.position, radius: planet.scale.x, bestSize: 0, visibleTime: 0,
    }))
    for (const field of scenery.rocks) {
      for (let i = 0; i < field.count; i++) {
        field.getMatrixAt(i, matrix)
        center.setFromMatrixPosition(matrix)
        const radius = matrix.getMaxScaleOnAxis()
        for (const p of planets) closestRock = Math.min(closestRock, center.distanceTo(p.center) - p.radius - radius)
      }
    }
    for (let tick = 0; tick <= FLIGHT_DURATION * 100; tick++) {
      const t = tick / 100
      const { rush, fade } = flightPose(t, mobile ? 14 : 6, camera.position, camera.rotation, mobile, aspect)
      camera.fov = 45 + LENS_TRAVEL * rush
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
      frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
      for (const p of planets) {
        const d = camera.position.distanceTo(p.center)
        clearance = Math.min(clearance, d - p.radius)
        if (frustum.planes.every(plane => plane.distanceToPoint(p.center) > p.radius)) {
          const halfView = Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * Math.min(1, aspect))
          p.bestSize = Math.max(p.bestSize, Math.asin(p.radius / d) / halfView)
          p.visibleTime += .01
        }
      }
      if (t < 4.3 || t > 6) continue
      scenery.update(t, rush, fade)
      scenery.root.updateMatrixWorld()
      const belt = scenery.belt
      for (let i = 0; i < belt.count; i++) {
        belt.getMatrixAt(i, matrix)
        matrix.premultiply(belt.matrixWorld)
        center.setFromMatrixPosition(matrix)
        const radius = matrix.getMaxScaleOnAxis()
        beltClearance = Math.min(beltClearance, camera.position.distanceTo(center) - radius)
        if (t === RINGED_PLANET_VIEW_TIME) {
          assert(frustum.planes.every(plane => plane.distanceToPoint(center) > radius),
            `complete silhouette of the authored belt at aspect ${aspect}`)
        }
      }
    }
    for (const p of planets) {
      assert(p.bestSize > .3, `readable disk on the shorter screen axis at aspect ${aspect}`)
      assert(p.visibleTime > .3, 'each planet is fully visible before the close pass')
    }
  }
  scenery.destroy()
  assert(clearance > 4 && closestRock > 2 && beltClearance > 3, 'clear route and no rocks intersecting planets')
  console.log(mobile ? 'mobile' : 'desktop', layouts.length, 'layouts, min clearances (camera, rock, belt)',
    [clearance, closestRock, beltClearance].map(n => n.toFixed(2)))
}
