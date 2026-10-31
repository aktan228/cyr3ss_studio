import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as THREE from 'three'
import Installation,{installationStages} from '../src/Experience/World/InstagramInstallation.js'
const parent=new THREE.Group(),installation=new Installation(parent,{uTime:{value:0},uMotion:{value:1},uFlow:{value:0}})
assert.deepEqual(installation.group.children,[installation.shell],'Only the floating field remains; no capsule or projector is allocated')
const geometry=installation.shell.geometry
assert.equal(geometry.index,null,'Every triangle has independent barycentric corners')
assert.equal(geometry.attributes.position.count/3,6144)
for(const attribute of Object.values(geometry.attributes))assert.ok(attribute.array.every(Number.isFinite))
for(let i=0;i<geometry.attributes.aBary.count;i++)assert.equal(geometry.attributes.aBary.array[i*3+i%3],1)
assert.equal(installation.shell.material.depthWrite,false)
let freed=0
for(const resource of [installation.shell.geometry,installation.shell.material])resource.addEventListener('dispose',()=>freed++)
const snapshots=[]
for(let i=0;i<=100;i++) {
  const stage=installation.update(i/100)
  assert.ok(stage.shell>=stage.particles && stage.shell<=1 && stage.particles>=0)
  snapshots.push(stage)
}
for(let i=100;i>=0;i--)assert.deepEqual(installation.update(i/100),snapshots[i],'Reverse is symmetric')
assert.equal(installation.shell.visible,false)
installation.update(1)
assert.equal(installation.shell.visible,true)
assert.equal(installationStages(1).particles,1)
installation.destroy()
assert.equal(freed,2)
assert.equal(parent.children.length,0)
const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8')
assert.ok(!html.includes('id="instagram-contact"'),'Contact button and captions are removed from the DOM')
console.log('PASS: flask only, ordered reveal, reversible stages, disposal and removed contact markup. Visual GPU verification remains outstanding.')
