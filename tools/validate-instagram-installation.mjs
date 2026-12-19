import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as THREE from 'three'
import Installation,{installationStages} from '../src/Experience/World/InstagramInstallation.js'
const parent=new THREE.Group(),installation=new Installation(parent,{uTime:{value:0},uMotion:{value:1},uFlow:{value:0}})
assert.deepEqual(installation.group.children,[installation.shell,installation.rings.group],'Only the floating field and two luminous outlines are allocated')
assert.equal(installation.rings.levels.length,2)
const arcs=installation.rings.geometry
const { innerRadius, outerRadius, thetaLength }=arcs.parameters
assert(arcs.isBufferGeometry && arcs.type==='RingGeometry','Each light strip is a narrow annular ribbon')
assert.equal((innerRadius+outerRadius)/2,1.9*installation.shell.scale.x)
assert(outerRadius-innerRadius<.3 && thetaLength<Math.PI,'The arcs have real open gaps and no centre fill')
for(const {group,material} of installation.rings.levels) {
  assert.equal(group.children.length,2,'Each outline retains the two original arc gaps')
  assert(group.children.every(mesh=>mesh.geometry===arcs && mesh.material===material))
  assert.equal(group.children[1].rotation.z-group.children[0].rotation.z,Math.PI)
  assert.equal(material.depthWrite,false)
  assert.equal(material.forceSinglePass,true)
}
const geometry=installation.shell.geometry
assert.equal(geometry.index,null,'Every triangle has independent barycentric corners')
assert.equal(geometry.attributes.position.count/3,6144)
for(const attribute of Object.values(geometry.attributes))assert.ok(attribute.array.every(Number.isFinite))
for(let i=0;i<geometry.attributes.aBary.count;i++)assert.equal(geometry.attributes.aBary.array[i*3+i%3],1)
assert.equal(installation.shell.material.depthWrite,false)
let freed=0
for(const resource of [installation.shell.geometry,installation.shell.material,installation.rings.geometry,...installation.rings.levels.map(l=>l.material)])resource.addEventListener('dispose',()=>freed++)
const snapshots=[]
function sample(progress) {
  const stage=installation.update(progress)
  const levels=installation.rings.levels.map(({group,material})=>[
    group.visible,group.rotation.y,group.scale.x,material.uniforms.uBuild.value
  ])
  return {...stage,levels}
}
for(let i=0;i<=100;i++) {
  const stage=sample(i/100)
  assert.ok(stage.shell>=stage.particles && stage.shell<=1 && stage.particles>=0)
  snapshots.push(stage)
}
assert(snapshots[35].levels[0][3]>snapshots[35].levels[1][3],'Lower arc leads upper arc')
for(let i=100;i>=0;i--)assert.deepEqual(sample(i/100),snapshots[i],'Reverse is symmetric')
assert.equal(installation.shell.visible,false)
assert.ok(installation.rings.levels.every(l=>!l.group.visible),'Both outlines disappear when leaving')
installation.update(1)
assert.equal(installation.shell.visible,true)
assert.ok(installation.rings.levels.every(l=>l.group.visible && l.material.uniforms.uBuild.value===1))
const halfHeight=installation.rings.levels[1].group.position.y
assert.equal(installation.rings.levels[0].group.position.y,-halfHeight)
assert(halfHeight>1.85 && halfHeight<2.05,'The far edges clear the bevel at final perspective')
const rotation=installation.rings.levels[0].group.rotation.y
installation.update(1)
assert.equal(installation.rings.levels[0].group.rotation.y,rotation,'A paused shared clock leaves the outlines still')
const topRotation=installation.rings.levels[1].group.rotation.y
installation.uniforms.uTime.value=1
installation.update(1)
assert(installation.rings.levels[0].group.rotation.y<rotation && installation.rings.levels[1].group.rotation.y>topRotation,'The two heights counter-rotate')
installation.uniforms.uMotion.value=0
installation.update(1)
assert.equal(installation.rings.levels[0].group.rotation.y,rotation,'Reduced motion keeps the arcs still')
assert.equal(installationStages(1).particles,1)
installation.destroy()
assert.equal(freed,5,'Shared arc geometry is freed only once')
assert.equal(parent.children.length,0)
const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8')
assert.ok(html.includes('href="https://www.instagram.com/cyr3s_com/"'),'The requested contact button links to the confirmed Instagram profile')
const hologram=fs.readFileSync(new URL('../src/Experience/World/InstagramHologram.js',import.meta.url),'utf8')
assert.ok(!hologram.includes('InstagramPlanetSurface') && !hologram.includes('InstagramFloatingPlatform'),'The final scene allocates neither terrain nor platform')
console.log('PASS: shared annular geometry, two counter-rotating levels, reversible reveal, reduced motion, disposal, no terrain/platform, Instagram contact link.')
