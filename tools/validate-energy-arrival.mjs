import assert from 'node:assert/strict'
import * as THREE from 'three'
import Hologram from '../src/Experience/World/InstagramHologram.js'
import {createJourneyPath,journeyPose,arrivalDistance,arrivalDirection} from '../src/Experience/JourneyPath.js'
class Events {addEventListener(){} removeEventListener(){}}
globalThis.window=new Events();globalThis.document={hidden:false,querySelector:()=>null}
const preference={matches:false};globalThis.matchMedia=()=>preference
function fixture(){
 const camera=new THREE.PerspectiveCamera(45,1.6,.1,600);camera.position.z=5;camera.updateMatrixWorld()
 const e={canvas:new Events(),scene:new THREE.Scene(),sizes:{width:1280,height:800},time:{delta:16},ready:true,navigation:{route:{},progress:.95,transitioning:true},camera:{instance:camera},renderer:{instance:{extensions:{has:()=>false}}}}
 const h=new Hologram(e);h.setTarget(new THREE.Vector3(),new THREE.Vector3(0,0,1),new THREE.Vector3(0,1,0));return {e,h}
}
const early=fixture();early.e.navigation.progress=.94;early.h.update();assert(!early.h.particles.visible&&!early.h.energy.group.visible,'ball stays hidden before perpendicular alignment');early.h.destroy()
const {e,h}=fixture();h.update()
assert(h.energy.group.visible&&h.particles.visible,'brief incoming energy is visible')
assert.equal(h.uniforms.uMorph.value,0);assert.equal(h.installation.shell.visible,false)
for(let i=0;i<60;i++)h.update()
assert.equal(h.assembly,0,'far approach can hold the charge')
assert(h.group.quaternion.angleTo(h.baseQuaternion)<1e-10,'installation already upright before construction')
e.navigation.progress=.96
let sawBuild=false,sawMorph=false
for(let i=0;i<35;i++) {
 h.update();sawBuild ||= h.installation.shell.visible&&h.assembly<.8
 sawMorph ||= h.uniforms.uMorph.value>.2&&h.uniforms.uMorph.value<.8
 assert(h.group.quaternion.angleTo(h.baseQuaternion)<1e-10,'no installation turn during construction')
 assert(h.model.quaternion.angleTo(new THREE.Quaternion())<1e-10,'statue does not stand itself up')
}
assert(sawBuild&&sawMorph);assert.equal(h.reveal,1,'energy becomes the icon within .56 seconds while camera still approaches')
assert(h.assembly<1,'container retains its own slower construction animation')
for(let i=0;i<35;i++)h.update();assert.equal(h.assembly,1)
assert.equal(h.energy.group.visible,false);assert.equal(h.isInteractive(),false)
e.navigation.progress=1;e.navigation.transitioning=false;h.update();assert(h.isInteractive())
const time=h.clock;document.hidden=true;h.update();assert.equal(h.clock,time);document.hidden=false
e.navigation.progress=.95;e.navigation.transitioning=true
for(let i=0;i<70;i++)h.update()
assert.equal(h.assembly,0);assert(h.energy.group.visible)
let freed=0;for(const r of [h.energy.geometry,h.energy.material,h.energy.texture,h.energy.glowMaterial])r.addEventListener('dispose',()=>freed++)
h.destroy();assert.equal(freed,4);assert.equal(e.scene.children.length,0)
const reduced=fixture();preference.matches=true;reduced.e.navigation.progress=.96;reduced.h.update();assert.equal(reduced.h.clock,0);assert.equal(reduced.h.assembly,1);assert(!reduced.h.energy.group.visible);reduced.h.destroy();preference.matches=false
// Real chapter damping: the ball resolves before the crown pass, without waiting for arrival.
const timed=fixture();let extinguished=null
for(let frame=0;frame<180;frame++){
 const t=frame*.016;timed.e.navigation.progress=.9+.1*(1-Math.exp(-2.5*t));timed.h.update()
 if(timed.h.reveal===1&&extinguished===null)extinguished=t
}
assert(extinguished<.95,'short energy stage completes before crown at roughly .92 s')
timed.h.destroy()
for(const aspect of [1.6,390/844,844/390])for(const rolled of [false,true]){
 const camera={instance:new THREE.PerspectiveCamera(45,aspect,.1,600),focus:new THREE.Vector3(),distance:8.5}
 camera.instance.position.set(0,0,8.5);if(rolled){camera.instance.position.applyEuler(new THREE.Euler(.4,1.2,.2));camera.instance.up.set(.2,1,.3).normalize()}
 camera.instance.lookAt(0,0,0);camera.instance.updateMatrixWorld()
 const route=createJourneyPath(camera),target=route.targets[4],p=new THREE.Vector3(),f=new THREE.Vector3(),up=new THREE.Vector3()
 const sample=x=>{journeyPose(route,x,p,f,up);return p.clone()}
 const start=sample(.9),crown=sample(.99),front=sample(1)
 assert(start.clone().sub(target).dot(route.up)>crown.clone().sub(target).dot(route.up),'arrive from sky without first climbing')
 assert(crown.clone().sub(target).dot(route.up)>3,'pass above crown')
 assert(crown.distanceTo(target)<arrivalDistance(camera)*1.1,'approach close to statue crown')
 for(const progress of [.948,.95,.96,.975,.99]) {
  sample(progress)
  const offset=p.clone().sub(target)
  assert(offset.clone().addScaledVector(route.up,-offset.dot(route.up)).length()<1e-9,'dive stays exactly above target center')
  assert(f.clone().sub(p).normalize().dot(route.up)<-1+1e-12,'view is perpendicular straight down')
  assert(Math.abs(up.dot(route.up))<1e-10,'horizontal up prevents top-down lookAt singularity')
 }
 assert(Math.abs(front.clone().sub(target).dot(route.up))<1e-9,'finish at statue center height')
 assert(Math.abs(front.distanceTo(target)-arrivalDistance(camera))<1e-9)
 let height=Infinity,min=Infinity
 for(let i=0;i<=2000;i++){
  const x=.9+i/20000;sample(x)
  const y=p.clone().sub(target).dot(route.up)
  assert(y<=height+1e-7,'camera only descends, no preliminary rise');height=y
  min=Math.min(min,...route.targets.map(c=>c.distanceTo(p)))
  assert([...p.toArray(),...up.toArray()].every(Number.isFinite))
  assert(Math.abs(f.clone().sub(p).normalize().dot(up))<.99,'no lookAt flip')
  const reverse=sample(1-(2000-i)/20000)
  assert(reverse.distanceTo(sample(x))<1e-9,'reverse uses same route')
 }
 assert(min>1.6,`clearance ${min}`)
 for(const join of [.918,.948,.99,1])assert(sample(Math.max(.9,join-1e-7)).distanceTo(sample(Math.min(1,join+1e-7)))<.001,'continuous joins')
 camera.instance.aspect=aspect<1?1.6:.46;const d=arrivalDistance(camera)
 route.targets.forEach((t,i)=>route.positions[i+2].copy(t).addScaledVector(arrivalDirection(i,route.approachDirections[i],route.up),d))
 assert(Math.abs(sample(1).distanceTo(target)-d)<1e-9,'resize keeps final framing')
}
console.log('PASS: alignment → perpendicular vertical dive → front, fixed installation, energy morph <.56 s before crown, 3 aspects/rotated frames, clearance, joins, reverse, resize, pause, reduced motion and disposal.')
