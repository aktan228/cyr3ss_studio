import assert from 'node:assert/strict'
import * as THREE from 'three'
import JourneyWarp, {warpRush} from '../src/Experience/World/JourneyWarp.js'
import PlanetCore from '../src/Experience/World/PlanetCore.js'
import {createFractureUniforms,applyFractureMotion} from '../src/Experience/World/FractureMotion.js'

assert.equal(warpRush(0),0);assert.equal(warpRush(.5),0);assert.equal(warpRush(1),0)
assert.equal(warpRush(.36),1);assert(warpRush(.28)<warpRush(.32));assert(warpRush(.44)<warpRush(.4))
assert.equal(warpRush(.36,true),0)
for(const width of [390,1440]) {
  const camera=new THREE.PerspectiveCamera(45,width/900,.1,600)
  const warp=new JourneyWarp({camera:{instance:camera},sizes:{width}})
  assert.equal(warp.root.parent,camera)
  warp.update(.36)
  assert(warp.root.visible && warp.lineMaterial.opacity>.7)
  const attrs=warp.lineGeometry.attributes.position
  assert(attrs.array.every(Number.isFinite))
  let longest=0,central=0
  for(let i=0;i<warp.count;i++) {
    const dx=attrs.getX(i*2+1)-attrs.getX(i*2),dy=attrs.getY(i*2+1)-attrs.getY(i*2)
    longest=Math.max(longest,dx)
    assert.equal(attrs.getZ(i*2),attrs.getZ(i*2+1),'no radial depth tunnel')
    assert(dx>0 && Math.abs(dy/dx-.16)<1e-4,'all streaks have a common straight heading, no spiral')
    if(Math.abs(warp.seeds[i*4])<.35 && Math.abs(warp.seeds[i*4+1])<.35)central++
  }
  assert(central>=2,'Cartesian samples also occupy the center, no hollow cylinder')
  assert(longest>2,'visible long linear streaks')
  const held=attrs.array.slice();warp.update(.36)
  assert.deepEqual(attrs.array,held,'no time-based autoplay after wheel release')
  warp.update(.361)
  let checked=0
  for(let i=0;i<warp.count;i++) {
    const dx=attrs.getX(i*2+1)-held[(i*2+1)*3],dy=attrs.getY(i*2+1)-held[(i*2+1)*3+1]
    if(dx>0 && dx<1 && Math.abs(dy)<1){assert(Math.abs(dy/dx-.16)<1e-4,'motion is translation, not angular rotation');checked++}
  }
  assert(checked>warp.count*.8)
  camera.aspect=width<768 ? 1.8 : .46;warp.update(.36)
  assert(attrs.array.every(Number.isFinite),'viewport resize keeps planar distribution finite')
  warp.update(.36,true);assert(!warp.root.visible)
  warp.update(.5);assert(!warp.root.visible,'effect gone at first stop')
  warp.update(.36);warp.hide();assert(!warp.root.visible,'inspection clears the warp overlay')
  let disposed=0
  for(const resource of [warp.geometry,warp.lineGeometry,warp.lineMaterial,warp.pointMaterial])resource.addEventListener('dispose',()=>disposed++)
  warp.destroy();assert.equal(disposed,4);assert.equal(camera.children.length,0)
}
// Warp overlays the flight while the persistent fragments stay opaque.
const stops = [new THREE.Vector3(0,0,-30),new THREE.Vector3(20,0,-40),new THREE.Vector3(-10,0,-55)]
const core=Object.assign(Object.create(PlanetCore.prototype),{
  fractureAsset:new THREE.Object3D(),fractureUniforms:createFractureUniforms(),
  shardFrames: Array.from({ length: 3 }, () => new THREE.Quaternion()),
  shardCenters:[new THREE.Vector3(0,1,0),new THREE.Vector3(-1,-1,0),new THREE.Vector3(1,-1,0)],
})
const exits = [new THREE.Vector3(-24,15,0),new THREE.Vector3(24,10,0),new THREE.Vector3(0,-24,0)]
core.setShardRoute(stops, stops.map(target => target.clone().normalize().negate()), exits, new THREE.Vector3(0, 1, 0))
assert.deepEqual(core.fractureUniforms.uShardTargets.value, stops)
const material=new THREE.MeshStandardMaterial()
applyFractureMotion(material,core.fractureUniforms)
const shader={uniforms:{},vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader}
material.onBeforeCompile(shader)
assert(shader.vertexShader.includes('shardRotate(position - fractureCenter)'))
assert(!shader.fragmentShader.includes('screenDoor'))
material.dispose()
console.log('PASS: straight parallel warp with central coverage, translational motion, resize, ramp/brake, continuous fragment flight, freeze/reduced motion and GPU disposal.')
