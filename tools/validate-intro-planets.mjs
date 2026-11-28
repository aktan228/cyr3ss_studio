import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as THREE from 'three'
import { INTRO_PLANET_PLACEMENTS } from '../src/Experience/World/FlightScenery.js'
import { flightPose, FLIGHT_DURATION } from '../src/Experience/World/FlightPath.js'
assert.equal(INTRO_PLANET_PLACEMENTS[0][0], 'Tatooine')
assert.ok(INTRO_PLANET_PLACEMENTS.every((p,i,a) => !i || p[5] < a[i-1][5]), 'planets follow flight direction')
assert.deepEqual(INTRO_PLANET_PLACEMENTS[1], ['Commerce', 7, 28, 8, -12, 245, 5])
assert.deepEqual(INTRO_PLANET_PLACEMENTS[2], ['Mercury', 6, -22, -7, 10, 145, 5])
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
for (const mobile of [false,true]) {
  let clearance=Infinity
  for(const [, ,desktopX,mobileX,y,z,radius] of INTRO_PLANET_PLACEMENTS) {
    const center=new THREE.Vector3(mobile?mobileX:desktopX,y,z)
    for(let t=0;t<=FLIGHT_DURATION;t+=.01) {
      const position=new THREE.Vector3(),rotation=new THREE.Euler()
      flightPose(t,mobile?14:6,position,rotation,mobile)
      clearance=Math.min(clearance,position.distanceTo(center)-radius)
    }
  }
  assert.ok(clearance>2,'new planets stay away from the camera route')
  console.log(mobile?'mobile':'desktop','minimum new-planet clearance',clearance)
}
