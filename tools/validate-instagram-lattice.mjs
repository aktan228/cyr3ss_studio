import assert from 'node:assert/strict'
import * as THREE from 'three'
import {instagramSurfaces,sampleInstagram} from '../src/Experience/World/InstagramHologram.js'
import Lattice from '../src/Experience/World/InstagramLattice.js'

for(const side of [96,192]) {
  const samples=sampleInstagram(side*side),uvs=new Float32Array(side*side*2)
  for(let i=0;i<side*side;i++){uvs[i*2]=(i%side+.5)/side;uvs[i*2+1]=(Math.floor(i/side)+.5)/side}
  const parent=new THREE.Group(),shared={},lattice=new Lattice(parent,shared,instagramSurfaces(),{...samples,uvs},side===96)
  const g=lattice.geometry
  assert.equal(g.index,null,'Barycentric wireframe uses independent triangle corners')
  assert.equal(g.attributes.position.count%3,0)
  for(const attr of Object.values(g.attributes))assert.ok(attr.array.every(Number.isFinite),'All lattice data must be finite')
  for(const value of g.attributes.aParticleUv.array)assert.ok(value>0 && value<1)
  for(let i=0;i<g.attributes.aBary.count;i++)assert.equal(g.attributes.aBary.array[i*3+i%3],1)
  assert.equal(lattice.material.uniforms,shared,'Lattice follows the same simulation uniforms')
  assert.equal(lattice.material.depthWrite,false,'The lattice cannot fill the transparent logo interior')
  let freed=0
  for(const resource of [lattice.geometry,lattice.material])resource.addEventListener('dispose',()=>freed++)
  console.log(`${side}: ${g.attributes.position.count/3} lattice triangles`)
  lattice.destroy()
  assert.equal(freed,2)
  assert.equal(parent.children.length,0)
}
console.log('PASS: triangular topology, finite attributes, particle bindings, shared uniforms, transparent material and disposal. Shader appearance remains unverified.')
