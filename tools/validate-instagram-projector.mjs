import assert from 'node:assert/strict'
import * as THREE from 'three'
import Installation from '../src/Experience/World/InstagramInstallation.js'

const parent=new THREE.Group(),shared={uTime:{value:0},uMotion:{value:1},uFlow:{value:0}}
const installation=new Installation(parent,shared,{presentation:'projector'}),projector=installation.projector
assert.ok(projector,'Experimental projector is enabled')
assert.deepEqual(installation.group.children,[installation.shell,projector.group])
assert.equal(projector.uniforms.uTime,shared.uTime)
assert.equal(projector.uniforms.uMotion,shared.uMotion)
const resources=new Map()
installation.group.traverse(object=>{
  for(const resource of [object.geometry,object.material].filter(Boolean))if(!resources.has(resource)) {
    resources.set(resource,0);resource.addEventListener('dispose',()=>resources.set(resource,resources.get(resource)+1))
  }
  if(object.geometry)for(const attr of Object.values(object.geometry.attributes))assert.ok(attr.array.every(Number.isFinite))
})
const snapshots=[]
for(let i=0;i<=100;i++) {
  installation.update(i/100)
  const power=projector.uniforms.uPower.value
  assert.ok(power>=0 && power<=1)
  snapshots.push([power,projector.group.position.y,projector.body.material.opacity])
}
assert.equal(projector.group.visible,true)
assert.equal(projector.beam.material.depthWrite,false)
assert.equal(projector.uniforms.uPower.value,1)
for(let i=100;i>=0;i--) {
  installation.update(i/100)
  assert.deepEqual([projector.uniforms.uPower.value,projector.group.position.y,projector.body.material.opacity],snapshots[i],'Assembly and departure are reversible')
}
assert.equal(projector.group.visible,false)
assert.equal(projector.beam.visible,false)
installation.destroy()
assert.equal(parent.children.length,0)
assert.ok([...resources.values()].every(count=>count===1),'Shared materials and owned geometries are freed exactly once')
console.log('PASS: projector option, shared motion uniforms, finite geometry, reversible reveal, hidden endpoints and complete disposal. Visual appearance is unverified.')
