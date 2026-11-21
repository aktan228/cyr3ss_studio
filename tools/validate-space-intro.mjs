import assert from 'node:assert/strict'
import * as THREE from 'three'
import {flightPose,FLIGHT_DURATION,FINAL_RUSH_START,FINAL_RUSH_PEAK,INTRO_PLANET_PLACEMENTS,INTRO_BELT_PLACEMENT} from '../src/Experience/World/FlightPath.js'
import EclipseIntro from '../src/Experience/World/EclipseIntro.js'
const nodes=[]
const events=new Map()
const body={dataset:{},classList:{add(){}},append(node){nodes.push(node)}}
globalThis.document={hidden:false,body,activeElement:null,createElement(){return {setAttribute(){},addEventListener(){},removeEventListener(){},remove(){this.removed=true}}}}
globalThis.window={addEventListener(k,v){events.set(k,v)},removeEventListener(k){events.delete(k)}}
const motion={matches:false,addEventListener(){},removeEventListener(){}}
globalThis.matchMedia=()=>motion
function fixture(aspect=1.6) {
 const camera={instance:new THREE.PerspectiveCamera(45,aspect,.1,600), homeQuaternion:new THREE.Quaternion().setFromEuler(new THREE.Euler(-.12,2.15,0,'YXZ')), orbitQuaternion:new THREE.Quaternion(),focus:new THREE.Vector3(),angularVelocity:{x:0,y:0},updateCameraTransform(){this.instance.position.set(0,0,this.distance).applyQuaternion(this.orbitQuaternion);this.instance.quaternion.copy(this.orbitQuaternion)}}
 camera.orbitQuaternion.copy(camera.homeQuaternion)
 const world={planetCore:{group:new THREE.Group(),framingRadius:1.65,setReveal(v){this.reveal=v}},stars:{points:new THREE.Points(),setReveal(){}},nebula:{setReveal(){}},environment:{}}
 for(const key of ['ambientLight','fillLight','keyLight','rimLight']) world.environment[key]={intensity:0}
 world.environment.introLight = new THREE.DirectionalLight(0xb4d7ff,0)
 const e={camera,world,scene:new THREE.Scene(),sizes:{width:aspect<1?390:1440},time:{delta:16},renderer:{instance:{setClearColor(){}}},ready:false}
 e.intro=new EclipseIntro(e)
 return e
}
const position=new THREE.Vector3(),rotation=new THREE.Euler()
let previous=Infinity
for(let t=0;t<FLIGHT_DURATION;t+=1/120){
 flightPose(t,6,position,rotation)
 assert(position.z<=previous+1e-9,'always travel forward')
 assert([...position.toArray(),...rotation.toArray().slice(0,3)].every(Number.isFinite))
 previous=position.z
}
function sample(t){const p=new THREE.Vector3();flightPose(t,6,p,rotation);return p}
function velocity(t){return sample(t+.001).sub(sample(t-.001)).multiplyScalar(500)}
assert(Math.abs(velocity(2).z-velocity(10).z)<.01,'steady forward speed throughout the planetary views')
assert(-velocity(FINAL_RUSH_PEAK).z>-velocity(10).z*1.6,'accelerate along the route at the end of the cruise')
assert(velocity(FLIGHT_DURATION-.25).length()<velocity(FINAL_RUSH_PEAK).length(),'brake near HOME')
for(const t of [FINAL_RUSH_START,FINAL_RUSH_PEAK]) {
 assert(velocity(t-.001).distanceTo(velocity(t+.001))<.25,'continuous velocity at joins')
}
assert(sample(3.6).x>8&&sample(6.65).x< -8&&sample(9.1).x>8&&sample(11.08).x< -7,
 'the camera travels along alternating lateral arcs')
const desktopStart = new THREE.Euler()
const mobileStart = new THREE.Euler()
flightPose(1.4, 6, position, desktopStart)
flightPose(1.4, 14, position, mobileStart, true)
assert(desktopStart.equals(mobileStart), 'no layout-dependent glance during the Tatooine pass')
const glanceTargets = [...INTRO_PLANET_PLACEMENTS.slice(1).map(planet=>planet.slice(2,6)), INTRO_BELT_PLACEMENT]
for (const mobile of [false,true]) {
 const camera = new THREE.PerspectiveCamera(45,mobile?390/844:1.6,.1,600)
 const lastHeading = new THREE.Quaternion()
 const nextHeading = new THREE.Quaternion()
 for (let frame=0;frame<=FLIGHT_DURATION*120;frame++) {
  flightPose(frame/120,mobile?14:6,position,rotation,mobile)
  nextHeading.setFromEuler(rotation)
  assert(lastHeading.angleTo(nextHeading)<THREE.MathUtils.degToRad(48/120),'turn rate stays below 48 degrees per second')
  lastHeading.copy(nextHeading)
 }
 for (const [i,times] of [[3.24,3.83],[6.32,7],[8.83,9.44],[10.99,11.27]].entries()) {
  for (const time of times) {
   const [desktopX,mobileX,y,z] = glanceTargets[i]
   const pose = flightPose(time,mobile?14:6,position,rotation,mobile)
   camera.position.copy(position)
   camera.rotation.copy(rotation)
   camera.updateMatrixWorld()
   const target = new THREE.Vector3(mobile?mobileX:desktopX,y,z).project(camera)
   assert(Math.abs(target.x)<.9&&Math.abs(target.y)<.9,'planet stays in view through its viewing window')
   assert.equal(pose.rush,0,'no rush during the views')
  }
 }
}
for(const aspect of [1440/900,390/844,844/390]) {
 const e=fixture(aspect),intro=e.intro
 intro.start()
 assert.equal(e.camera.instance.fov,45)
 assert.equal(intro.scenery.dustMaterial.uniforms.uOpacity.value,0)
 intro.apply(6)
 assert.equal(e.camera.instance.fov,45,'no opening angle change during planetary views')
 assert.equal(intro.scenery.dustMaterial.uniforms.uOpacity.value,0,'no rush dust during planetary views')
 intro.apply(FINAL_RUSH_PEAK)
 assert.equal(e.camera.instance.fov,49,'opening angle grows by just four degrees')
 assert(intro.scenery.dustMaterial.uniforms.uOpacity.value>0,'close dust is apparent at full speed')
 intro.apply(FLIGHT_DURATION)
 assert.equal(intro.scenery.dustMaterial.uniforms.uOpacity.value,0,'dust clears before HOME')
 for(let frame=0;frame<=Math.ceil(FLIGHT_DURATION/.016);frame++) {intro.update();assert(e.camera.instance.position.toArray().every(Number.isFinite))}
 assert(e.ready&&intro.done&&!intro.active)
 assert.equal(e.camera.instance.fov,45)
 assert(e.camera.instance.position.distanceTo(new THREE.Vector3(0,0,e.camera.distance).applyQuaternion(e.camera.homeQuaternion))<1e-9,'exact home handoff')
 assert.equal(e.scene.children.length,0,'temporary scenery removed')
 assert.equal(e.world.stars.points.position.length(),0,'background restored')
 assert.equal(intro.scenery.resources.size,0,'GPU resources disposed')
 intro.finish()
}
const e=fixture();e.intro.start();document.hidden=true;e.intro.update();assert.equal(e.intro.elapsed,0);document.hidden=false
for(let i=0;i<300;i++)e.intro.update()
e.camera.instance.aspect=.46;e.sizes.width=390;e.intro.fitCamera();assert(Math.abs(e.intro.elapsed-4.8)<1e-9)
e.intro.onKey({key:'Escape'});assert(e.ready)
const reduced=fixture();motion.matches=true;reduced.intro.start();assert(reduced.ready&&reduced.intro.done);motion.matches=false
const warmup=fixture()
const world=warmup.world
let reveal=0, skyVisible=false, frames=0
world.nebula.setReveal=value=>{reveal=value}
world.milkyWay={update(){skyVisible=reveal>0}}
world.stars.setReveal=value=>{world.stars.points.visible=value>0}
world.passingStars={group:{visible:false}}
warmup.postProcessing={update(){
 assert(skyVisible&&world.planetCore.group.visible&&world.stars.points.visible)
 assert(world.passingStars.group.visible)
 frames++
}}
warmup.intro.prepareHomeFrame()
assert.equal(frames,2)
assert(!skyVisible&&!world.planetCore.group.visible&&!world.stars.points.visible)
assert(!world.passingStars.group.visible)
assert(!warmup.intro.active&&!warmup.ready,'HOME warmup does not start the experience')
console.log('Flight: continuous route, acceleration/braking, 3 viewports, pause, resize, Escape, reduced motion, HOME warmup, exact handoff and disposal passed.')

