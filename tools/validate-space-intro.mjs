import assert from 'node:assert/strict'
import * as THREE from 'three'
import {flightPose,FLIGHT_DURATION,ORBIT_START,ORBIT_END,TATOOINE_PLACEMENT} from '../src/Experience/World/FlightPath.js'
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
 assert(position.z<=previous+1e-9,'orbit and cruise advance toward HOME')
 assert([...position.toArray(),...rotation.toArray().slice(0,3)].every(Number.isFinite))
 previous=position.z
}
function sample(t){const p=new THREE.Vector3();flightPose(t,6,p,rotation);return p}
function velocity(t){return sample(t+.001).sub(sample(t-.001)).multiplyScalar(500)}
assert(velocity(13).length()>velocity(10.5).length(),'accelerate after the orbit')
assert(velocity(20.5).length()<velocity(17).length(),'brake near home')
for(const t of [ORBIT_START,ORBIT_END,10.5,13,17,19]) {
 assert(velocity(t-.001).distanceTo(velocity(t+.001))<.2,'continuous velocity at joins')
}
for(const aspect of [1440/900,390/844,844/390]) {
 const e=fixture(aspect),intro=e.intro
 intro.start()
 const center = new THREE.Vector3(TATOOINE_PLACEMENT[aspect<1?3:2],TATOOINE_PLACEMENT[4],TATOOINE_PLACEMENT[5])
 const offsets = [ORBIT_START,(ORBIT_START+ORBIT_END)/2,ORBIT_END].map(t => {
   flightPose(t,e.camera.distance,position,rotation,aspect,aspect<1)
   const direction = new THREE.Vector3(0,0,-1).applyEuler(rotation)
   assert(direction.distanceTo(center.clone().sub(position).normalize())<1e-9,'camera watches the planet')
   return position.clone().sub(center).setY(0)
 })
 assert(Math.abs(offsets[0].angleTo(offsets[2])-Math.PI)<1e-7,'180-degree orbit')
 assert(Math.abs(offsets[0].angleTo(offsets[1])-Math.PI/2)<1e-7,'passes the planet flank')
 for(let frame=0;frame<Math.ceil(FLIGHT_DURATION/.016);frame++) {intro.update();assert(e.camera.instance.position.toArray().every(Number.isFinite))}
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
console.log('Flight: 180-degree orbit, continuous route, 3 viewports, pause, resize, Escape, reduced motion, HOME warmup, exact handoff and disposal passed.')

