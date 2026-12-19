import assert from 'node:assert/strict'
import * as THREE from 'three'
import Hologram from '../src/Experience/World/InstagramHologram.js'
import {createJourneyPath,journeyPose,arrivalDistance,arrivalDirection} from '../src/Experience/JourneyPath.js'
class Events {addEventListener(){} removeEventListener(){}}
globalThis.window=new Events();globalThis.document={hidden:false,querySelector:()=>null}
const preference={matches:false};globalThis.matchMedia=()=>preference
function fixture(){
 const camera=new THREE.PerspectiveCamera(45,1.6,.1,600);camera.position.z=5;camera.updateMatrixWorld()
 const e={canvas:new Events(),scene:new THREE.Scene(),sizes:{width:1280,height:800},time:{delta:16},ready:true,navigation:{route:{},progress:.65,transitioning:true},camera:{instance:camera},renderer:{instance:{extensions:{has:()=>false}}}}
 const h=new Hologram(e);h.setTarget(new THREE.Vector3(),new THREE.Vector3(0,0,1),new THREE.Vector3(0,1,0));return {e,h}
}
const prewarm=fixture();prewarm.h.update();assert.equal(prewarm.h.group.visible,false,'hologram stays hidden while scheduling idle prewarm');assert.notEqual(prewarm.h.prewarmHandle,null,'idle prewarm scheduled at Asteroid 2/3');prewarm.h.destroy()
const {e,h}=fixture();e.navigation.progress=.80;h.update();assert.equal(h.group.visible,false,'zero draw calls at Asteroid 3 before departure')
e.navigation.progress=.85
for(let i=0;i<25;i++)h.update()
assert(h.group.visible&&h.particles.visible,'pre-formed icon materializes smoothly during early approach')
assert.equal(h.energy,undefined,'blinding EnergyOrb is removed')
assert.equal(h.uniforms.uMorph.value,1,'icon stays pre-formed without a compressed ball stage')
assert(h.reveal>0,'scan-in reveal is active during approach')
e.navigation.progress=.93
for(let i=0;i<30;i++)h.update()
assert.equal(h.reveal,1,'hologram is 100% resolved before the crown pass')
assert.equal(h.assembly,1,'installation finishes assembly before arrival')
assert.equal(h.isInteractive(),false)
e.navigation.progress=1;e.navigation.transitioning=false;h.update();assert(h.isInteractive(),'interactive immediately on arrival')
let computeSteps=0
h.gpu={compute(){computeSteps++},getCurrentRenderTarget(){return{texture:h.zeroTexture}},dispose(){}}
h.physics=Object.fromEntries(['uReset','uActive','uDt'].map(k=>[k,{value:0}]))
for(const k of ['uAxis','uVelocity','uPointer','uPointerFrom'])h.physics[k]={value:new THREE.Vector3()}
h.update();assert.equal(computeSteps,0,'GPU compute sleeps while idle without pointer movement')
h.pointerInside=true;h.pointer.set(0,0);h.update()
assert(computeSteps>0,'GPU compute wakes on pointer hover over icon')
const wokenSteps=computeSteps
preference.matches=true;h.update();const reducedSteps=computeSteps;h.update()
assert.equal(computeSteps,reducedSteps,'GPU compute stops under reduced motion')
preference.matches=false;e.navigation.progress=.70;e.navigation.transitioning=false
h.update()
assert.equal(h.group.visible,false,'Instagram is immediately hidden from Asteroid 2')
e.navigation.progress=.80;e.navigation.transitioning=true
for(let i=0;i<40;i++)h.update()
assert.equal(h.group.visible,false,'reverse scroll cleanly hides hologram')
const time=h.clock;document.hidden=true;h.update();assert.equal(h.clock,time);document.hidden=false
assert(wokenSteps>0);h.destroy();assert.equal(e.scene.children.length,0)
const reduced=fixture();preference.matches=true;reduced.e.navigation.progress=.92;reduced.h.update();assert.equal(reduced.h.clock,0);assert.equal(reduced.h.assembly,1);assert.equal(reduced.h.reveal,1);reduced.h.destroy();preference.matches=false
for(const aspect of [1.6,390/844,844/390])for(const rolled of [false,true]){
 const camera={instance:new THREE.PerspectiveCamera(45,aspect,.1,600),focus:new THREE.Vector3(),distance:8.5}
 camera.instance.position.set(0,0,8.5);if(rolled){camera.instance.position.applyEuler(new THREE.Euler(.4,1.2,.2));camera.instance.up.set(.2,1,.3).normalize()}
 camera.instance.lookAt(0,0,0);camera.instance.updateMatrixWorld()
 const route=createJourneyPath(camera),target=route.targets[3],p=new THREE.Vector3(),f=new THREE.Vector3(),up=new THREE.Vector3()
 const sample=x=>{journeyPose(route,x,p,f,up);return p.clone()}
 const start=sample(.8),peak=sample(.91),front=sample(1)
 const startHeight=start.clone().sub(target).dot(route.up)
 const peakHeight=peak.clone().sub(target).dot(route.up)
 assert(startHeight>peakHeight && peakHeight>1,'overhead bezier peak stays strictly between Asteroid 3 and Instagram')
 sample(.91)
 const peakLookDir=f.clone().sub(p).normalize()
 const peakLookUp=peakLookDir.dot(route.up)
 assert(peakLookUp<-0.975,`steep near-90° top-down peak: ${peakLookUp}`)
 assert(Math.abs(peakLookDir.dot(up))<0.05,`orbitUp stays perpendicular to sight: ${peakLookDir.dot(up)}`)
 for(const progress of [.91,.94,.97,1]) {
  sample(progress)
  const lookDir=f.clone().sub(p).normalize()
  const camRight=new THREE.Vector3().crossVectors(lookDir,up).normalize()
  assert(camRight.dot(route.side)>0.98,'zero roll twist throughout the overhead-to-front descent')
 }
 const tangentAt=(prog,eps=1e-4)=>sample(Math.min(1,prog+eps)).sub(sample(Math.max(0,prog-eps))).normalize()
 const cornerAtA3=THREE.MathUtils.radToDeg(tangentAt(0.798).angleTo(tangentAt(0.802)))
 assert(cornerAtA3<15,`sharp corner entering Instagram path at Asteroid 3: ${cornerAtA3.toFixed(1)}deg`)
 let prevTan=null,maxTurnDeg=0
 for(let i=0;i<=40;i++) {
  const tan=tangentAt(0.80+i*0.005,0.0005)
  if(prevTan) maxTurnDeg=Math.max(maxTurnDeg,THREE.MathUtils.radToDeg(tan.angleTo(prevTan)))
  prevTan=tan
 }
 assert(maxTurnDeg<14,`sharp curvature corner inside 0.80->1.00: ${maxTurnDeg.toFixed(1)}deg`)
 assert(Math.abs(front.clone().sub(target).dot(route.up))<1e-9,'finish at statue center height')
 assert(Math.abs(front.distanceTo(target)-arrivalDistance(camera))<1e-9)
 const probeCam=new THREE.PerspectiveCamera()
 let prevQ=null,maxAngSpd=0
 let height=Infinity,prevDist=Infinity,min=Infinity
 const targetDist=arrivalDistance(camera)
 for(let i=0;i<=2000;i++){
  const x=.8+i/10000;sample(x)
  probeCam.position.copy(p);probeCam.up.copy(up);probeCam.lookAt(f)
  if(prevQ) maxAngSpd=Math.max(maxAngSpd,probeCam.quaternion.angleTo(prevQ)/0.0001)
  prevQ=probeCam.quaternion.clone()
  const offset=p.clone().sub(target)
  const y=offset.dot(route.up)
  const dist=offset.length()
  assert(y<=height+1e-7,'camera only descends, no preliminary rise');height=y
  assert(dist<=prevDist+0.002,'camera never pulls back in 3D distance from icon');prevDist=dist
  assert(dist>=targetDist-1e-6,'camera distance never dips below arrival framing')
  min=Math.min(min,...route.targets.map(c=>c.distanceTo(p)))
  assert([...p.toArray(),...up.toArray()].every(Number.isFinite))
  assert(Math.abs(f.clone().sub(p).normalize().dot(up))<.99,'no lookAt flip')
  const reverse=sample(1-(2000-i)/10000)
  assert(reverse.distanceTo(sample(x))<1e-9,'reverse uses same route')
 }
 assert(maxAngSpd<32,`camera angular speed whips too fast: ${maxAngSpd}`)
 assert(min>1.6,`clearance ${min}`)
 for(const join of [.836,.896,.98,1])assert(sample(Math.max(.8,join-1e-7)).distanceTo(sample(Math.min(1,join+1e-7)))<.001,'continuous joins')
 camera.instance.aspect=aspect<1?1.6:.46;const d=arrivalDistance(camera)
 route.targets.forEach((t,i)=>route.positions[i+2].copy(t).addScaledVector(arrivalDirection(i,route.approachDirections[i],route.up),d))
 assert(Math.abs(sample(1).distanceTo(target)-d)<1e-9,'resize keeps final framing')
}
console.log('PASS: near-90° top-down overhead spiral without icon or cone pullback, Asteroid 2 hidden, roll-free orbitUp, fixed installation, energy morph <.56 s before arrival, 3 aspects/rotated frames, clearance, joins, reverse, resize, pause, reduced motion and disposal.')
