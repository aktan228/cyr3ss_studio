import assert from 'node:assert/strict'
import * as THREE from 'three'
import JourneyWarp, {warpRush,shardRouteReveal} from '../src/Experience/World/JourneyWarp.js'
import PlanetCore from '../src/Experience/World/PlanetCore.js'
import {createFractureUniforms,applyFractureMotion} from '../src/Experience/World/FractureMotion.js'

assert.equal(warpRush(0),0);assert.equal(warpRush(.5),0);assert.equal(warpRush(1),0)
assert.equal(warpRush(.36),1);assert(warpRush(.28)<warpRush(.32));assert(warpRush(.44)<warpRush(.4))
assert.equal(warpRush(.36,true),0)
for(const p of [.27,.30,.32])assert.equal([0,1,2].reduce((sum,id)=>sum+shardRouteReveal(p,id),0),0,'no incoming group visible during relocation')
assert(shardRouteReveal(.34,0)>0 && shardRouteReveal(.34,0)<1,'guide silhouette appears early')
assert.deepEqual([0,1,2].map(id=>shardRouteReveal(.38,id)),[1,0,0],'one guide is visible in mid flight')
assert.deepEqual([0,1,2].map(id=>shardRouteReveal(.5,id)),[1,0,0],'first arrival presents one asteroid')
assert.deepEqual([0,1,2].map(id=>shardRouteReveal(.7,id)),[1,1,0])
assert.deepEqual([0,1,2].map(id=>shardRouteReveal(.8,id)),[1,1,1])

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
// Target assignment may permute the three IDs: reveal must follow visit order.
const core=Object.assign(Object.create(PlanetCore.prototype),{
  model:new THREE.Object3D(),fractureUniforms:createFractureUniforms(),
  shardCenters:[new THREE.Vector3(0,1,0),new THREE.Vector3(-1,-1,0),new THREE.Vector3(1,-1,0)],
})
core.setShardTargets([new THREE.Vector3(0,0,-30),new THREE.Vector3(20,0,-40),new THREE.Vector3(-10,0,-55)])
core.setJourneyVisibility(.5)
const visibility=core.fractureUniforms.uShardVisibility.value.toArray()
assert.equal(visibility.filter(v=>v===1).length,1)
assert.equal(core.shardRouteOrder[visibility.indexOf(1)],0)
const material=new THREE.MeshStandardMaterial()
applyFractureMotion(material,core.fractureUniforms)
const shader={uniforms:{},vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader}
material.onBeforeCompile(shader)
assert(shader.vertexShader.includes('vShardId = fractureParams.z'))
assert(shader.fragmentShader.includes('if (shardVisibility <= screenDoor) discard'))
assert.equal(shader.uniforms.uShardVisibility,core.fractureUniforms.uShardVisibility)
material.dispose()
console.log('PASS: straight parallel warp with central coverage, translational motion, resize, ramp/brake, single arrival, ID mapping, freeze/reduced motion and GPU disposal.')
