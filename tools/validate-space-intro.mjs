import assert from 'node:assert/strict'
import * as THREE from 'three'
import {flightPose,FLIGHT_DURATION} from '../src/Experience/World/FlightPath.js'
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
assert.equal(sample(1.4).x,0,'the camera skips targeting Tatooine')
for(const [time,planetZ,direction] of [[3.8,245,1],[6,145,-1],[8,90,1],[9.5,50,-1]]) {
 const point=sample(time)
 assert(point.z>planetZ+15&&point.x*direction>10,'the route banks away before reaching each planet')
 assert(rotation.y*direction<0,'the camera is looking toward the planet at the turn')
}
assert.equal(sample(11).x,0,'the camera returns to the centerline before HOME')
function velocity(t){return sample(t+.001).sub(sample(t-.001)).multiplyScalar(500)}
function acceleration(t){
 const step=.0001
 return sample(t+step).add(sample(t-step)).addScaledVector(sample(t),-2).multiplyScalar(1/step**2)
}
assert(velocity(5).length()>velocity(3).length()&&velocity(3).length()>velocity(1).length(),'progressive acceleration')
assert(velocity(12).length()<velocity(8).length(),'brake near home')
for(const t of [1.8,3.8,6,8,9.5,10.8]) {
 assert(velocity(t-.001).distanceTo(velocity(t+.001))<.2,'continuous velocity at joins')
 assert(acceleration(t-.0003).distanceTo(acceleration(t+.0003))<.15,'continuous acceleration through each turn')
}
for(const aspect of [1440/900,390/844,844/390]) {
 const e=fixture(aspect),intro=e.intro
 intro.start()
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

