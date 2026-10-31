import assert from 'node:assert/strict'
import * as THREE from 'three'
import Installation from '../src/Experience/World/InstagramInstallation.js'

const parent=new THREE.Group(),shared={uTime:{value:0},uMotion:{value:1},uFlow:{value:0}}
const installation=new Installation(parent,shared,{presentation:'capsule'}),capsule=installation.capsule
assert.ok(capsule,'Capsule is the active presentation')
assert.equal(installation.projector,null,'The projector is not allocated in capsule mode')
const resources=new Map()
installation.group.traverse(object=>{
  for(const resource of [object.geometry,object.material].filter(Boolean))if(!resources.has(resource)) {
    resources.set(resource,0);resource.addEventListener('dispose',()=>resources.set(resource,resources.get(resource)+1))
  }
  if(object.geometry)for(const attribute of Object.values(object.geometry.attributes))assert.ok(attribute.array.every(Number.isFinite))
})
const geometry=capsule.glass.geometry,positions=geometry.attributes.position,normals=geometry.attributes.normal
let walls=0
for(let i=0;i<positions.count;i++)if(Math.abs(positions.getY(i))<1.86) {
  const r=Math.hypot(positions.getX(i),positions.getZ(i))
  const radial=positions.getX(i)*normals.getX(i)+positions.getZ(i)*normals.getZ(i)
  if(r>1.84){assert.ok(radial>0,'Outer glass wall faces outward');walls++}
  if(r>1.8 && r<1.82)assert.ok(radial<0,'Inner glass wall faces inward')
}
assert.ok(walls>0)
assert.equal(capsule.glass.material.side,THREE.FrontSide)
assert.ok(capsule.glass.material.transmission>.95)
const snapshots=[]
for(let i=0;i<=100;i++) {
  installation.update(i/100)
  snapshots.push([capsule.glass.material.opacity,capsule.base.material.opacity,capsule.uniforms.uBuild.value])
}
assert.equal(capsule.glass.visible,true)
for(let i=100;i>=0;i--) {
  installation.update(i/100)
  assert.deepEqual([capsule.glass.material.opacity,capsule.base.material.opacity,capsule.uniforms.uBuild.value],snapshots[i])
}
assert.equal(capsule.group.visible,false)
installation.destroy()
assert.equal(parent.children.length,0)
assert.ok([...resources.values()].every(count=>count===1))
console.log('PASS: capsule default, no projector allocation, finite geometry, correct glass normals, reversible reveal and resource disposal. Visual quality remains unverified.')
