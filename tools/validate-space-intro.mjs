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
for(let t=0;t<11;t+=1/120){
 flightPose(t,6,position,rotation)
 assert(position.z<=previous+1e-9,'always travel forward')
 assert([...position.toArray(),...rotation.toArray().slice(0,3)].every(Number.isFinite))
 previous=position.z
}
function speed(t){const a=new THREE.Vector3(),b=new THREE.Vector3();flightPose(t-.001,6,a,rotation);flightPose(t+.001,6,b,rotation);return (a.z-b.z)/.002}
assert(speed(5)>speed(3)&&speed(3)>speed(1),'progressive acceleration')
assert(speed(9)<speed(7),'brake near home')
for(const t of [2,4.5,7,9]) assert(Math.abs(speed(t-.001)-speed(t+.001))<.2,'continuous velocity at joins')
for(const aspect of [1440/900,390/844,844/390]) {
 const e=fixture(aspect),intro=e.intro
 intro.start()
 for(let frame=0;frame<688;frame++) {intro.update();assert(e.camera.instance.position.toArray().every(Number.isFinite))}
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
console.log('Flight: continuous route, acceleration/braking, 3 viewports, pause, resize, Escape, reduced motion, exact home handoff and disposal passed.')

