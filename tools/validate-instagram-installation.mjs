import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as THREE from 'three'
import Installation,{installationStages} from '../src/Experience/World/InstagramInstallation.js'
const shared={uTime:{value:0},uMotion:{value:1},uFlow:{value:0},uStir:{value:0}}
const parent=new THREE.Group(),installation=new Installation(parent,shared)
const {group,disc,topDisc,mist,uniforms}=installation.rings
assert.deepEqual(installation.group.children,[installation.shell,group])
assert.deepEqual(group.children,[disc,topDisc,mist])
assert.equal(disc.geometry,topDisc.geometry)
assert.equal(disc.material,topDisc.material)
assert.equal(disc.position.y,-2.02)
assert.equal(topDisc.position.y,2.02)
assert.equal(mist.geometry.parameters.radiusTop,2.05)
for(const {material} of group.children) {
  assert.equal(material.depthWrite,false)
  assert.equal(material.blending,THREE.AdditiveBlending)
  assert.equal(material.uniforms.uTime,shared.uTime)
  assert.equal(material.uniforms.uStir,shared.uStir)
  assert.equal(material.uniforms.uBuild,uniforms.uBuild)
}
const geometry=installation.shell.geometry
assert.equal(geometry.index,null,'Every triangle has independent barycentric corners')
assert.equal(geometry.attributes.position.count/3,6144)
for(const attribute of Object.values(geometry.attributes))assert.ok(attribute.array.every(Number.isFinite))
for(let i=0;i<geometry.attributes.aBary.count;i++)assert.equal(geometry.attributes.aBary.array[i*3+i%3],1)
assert.equal(installation.shell.material.depthWrite,false)
const freed=new Map()
for(const resource of [geometry,installation.shell.material,disc.geometry,disc.material,mist.geometry,mist.material]) {
  freed.set(resource,0)
  resource.addEventListener('dispose',()=>freed.set(resource,freed.get(resource)+1))
}
const snapshots=[]
const snapshot=progress=>[installation.update(progress),uniforms.uBuild.value,group.visible,
  disc.scale.x,topDisc.scale.x,mist.scale.y]
for(let i=0;i<=100;i++) {
  const frame=snapshot(i/100),stage=frame[0]
  assert.ok(stage.shell>=stage.particles && stage.shell<=1 && stage.particles>=0)
  assert.ok(i===0 || frame[1]>=snapshots[i-1][1])
  snapshots.push(frame)
}
for(let i=100;i>=0;i--)assert.deepEqual(snapshot(i/100),snapshots[i],'Reverse is symmetric')
assert.equal(installation.shell.visible,false)
assert.equal(group.visible,false)
assert.equal(uniforms.uBuild.value,0)
installation.update(1)
assert.equal(installation.shell.visible,true)
assert.equal(group.visible,true)
assert.equal(uniforms.uBuild.value,1)
assert.ok(group.children.every(mesh=>mesh.scale.equals(new THREE.Vector3(1,1,1))))
assert.deepEqual(snapshot(1),snapshots.at(-1),'A paused shared clock leaves the projection still')
assert.equal(installationStages(1).particles,1)
installation.destroy()
for(const count of freed.values())assert.equal(count,1,'Each shared GPU resource is freed exactly once')
assert.equal(parent.children.length,0)
const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8')
assert.ok(html.includes('href="https://www.instagram.com/cyr3s_com/"'),'The requested contact button links to the confirmed Instagram profile')
const hologram=fs.readFileSync(new URL('../src/Experience/World/InstagramHologram.js',import.meta.url),'utf8')
assert.ok(!hologram.includes('InstagramPlanetSurface') && !hologram.includes('InstagramFloatingPlatform'),'The final scene allocates neither terrain nor platform')
console.log('PASS: field with two shared projection discs and mist, reversible reveal, paused clock, disposal, no terrain/platform and Instagram contact link.')
