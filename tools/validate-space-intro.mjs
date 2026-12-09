import assert from 'node:assert/strict'
import * as THREE from 'three'
import {flightPose,FLIGHT_DURATION,LANDING_START,LANDING_LEVEL_START,COMMERCE_ARC_START,COMMERCE_ARC_END,COMMERCE_PLACEMENT,MERCURY_PLACEMENT,RINGED_PLANET_PLACEMENT,RINGED_PLANET_VIEW_TIME} from '../src/Experience/World/FlightPath.js'
import EclipseIntro from '../src/Experience/World/EclipseIntro.js'
const nodes=[]
const events=new Map()
const body={dataset:{},classList:{add(){}},append(node){nodes.push(node)}}
globalThis.document={hidden:false,body,activeElement:null,createElement(){return {setAttribute(){},addEventListener(){},removeEventListener(){},remove(){this.removed=true}}}}
globalThis.window={addEventListener(k,v){events.set(k,v)},removeEventListener(k){events.delete(k)}}
const motion={matches:false,addEventListener(){},removeEventListener(){}}
globalThis.matchMedia=()=>motion
function fixture(aspect=1.6, width=aspect<1?390:1440) {
 const camera={instance:new THREE.PerspectiveCamera(45,aspect,.1,600), homeQuaternion:new THREE.Quaternion().setFromEuler(new THREE.Euler(-.12,2.15,0,'YXZ')), orbitQuaternion:new THREE.Quaternion(),focus:new THREE.Vector3(),angularVelocity:{x:0,y:0},updateCameraTransform(){this.instance.position.set(0,0,this.distance).applyQuaternion(this.orbitQuaternion);this.instance.quaternion.copy(this.orbitQuaternion)}}
 camera.orbitQuaternion.copy(camera.homeQuaternion)
 const world={planetCore:{group:new THREE.Group(),framingRadius:1.65,setReveal(v){this.reveal=v}},stars:{points:new THREE.Points(),setReveal(){}},nebula:{setReveal(){}},environment:{}}
 world.planetCore.homeSign={opacity:0,setOpacity(value){this.opacity=value}}
 for(const key of ['ambientLight','fillLight','keyLight','rimLight']) world.environment[key]={intensity:0}
 world.environment.introLight = new THREE.DirectionalLight(0xb4d7ff,0)
 const e={camera,world,scene:new THREE.Scene(),sizes:{width},time:{delta:16},renderer:{instance:{setClearColor(){}}},ready:false}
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
assert(Math.abs(COMMERCE_ARC_END - COMMERCE_ARC_START - 1.8) < 1e-9,'Commerce orbit lasts 1.8 seconds')
const blinkApproach = RINGED_PLANET_VIEW_TIME - 1.5
const beltClimbStart = RINGED_PLANET_VIEW_TIME - 2.7
for(const [time,planetZ,direction] of [[blinkApproach,90,1],[RINGED_PLANET_VIEW_TIME,50,-1]]) {
 const point=sample(time)
 assert(point.z>planetZ+15&&point.x*direction>10,'the route banks away before reaching each planet')
}
assert(Math.abs(sample(LANDING_START).x)<1e-9,'the camera joins the final approach on the centerline')
for(const mobile of [false,true]) {
 const previousHeading = new THREE.Quaternion()
 const heading = new THREE.Quaternion()
 for(let frame=0;frame<=FLIGHT_DURATION*120;frame++) {
  flightPose(frame/120,mobile?14:6,position,rotation,mobile)
  heading.setFromEuler(rotation)
  assert(previousHeading.angleTo(heading)<THREE.MathUtils.degToRad(95/120),
   'the camera never jumps when Commerce passes behind it')
  previousHeading.copy(heading)
 }
 const center = new THREE.Vector3(COMMERCE_PLACEMENT[mobile?3:2],COMMERCE_PLACEMENT[4],COMMERCE_PLACEMENT[5])
 const offsets = [COMMERCE_ARC_START,COMMERCE_ARC_END].map(time=>{
  flightPose(time,mobile?14:6,position,rotation,mobile)
  return position.clone().sub(center).setY(0)
 })
 assert(Math.abs(offsets[0].length()-offsets[1].length())<.001,'Commerce pass follows an arc of constant radius')
 assert(offsets[0].angleTo(offsets[1])>Math.PI/2&&offsets[1].z<0,'camera reaches the far side of Commerce')
 const exit = position.clone()
 const towardsMercury = new THREE.Vector3(MERCURY_PLACEMENT[mobile?3:2],0,MERCURY_PLACEMENT[5]).sub(exit).setY(0)
 const departure = [0, .4, .8, 1.2].map(offset => {
  flightPose(COMMERCE_ARC_END + offset,mobile?14:6,position,rotation,mobile)
  return { point: position.clone().setY(0), gaze: new THREE.Quaternion().setFromEuler(rotation) }
 })
 for(let i=1;i<departure.length;i++) {
  assert(departure[i].point.distanceTo(departure[i-1].point)>4,'the camera advances throughout the turn')
  assert(departure[i].gaze.angleTo(departure[i-1].gaze)>.06,'the gaze keeps turning during translation')
 }
 const last = departure[3].point.clone().sub(departure[2].point)
 const chord = new THREE.Line3(departure[0].point, departure[3].point)
 const middle = departure[1].point
 assert(chord.closestPointToPoint(middle,true,new THREE.Vector3()).distanceTo(middle)>.35,
  'the exit changes course along an arc')
 assert(last.angleTo(towardsMercury)<.35,'the arc leads toward Mercury')
 flightPose((COMMERCE_ARC_START + COMMERCE_ARC_END) / 2,mobile?14:6,position,rotation,mobile)
 const gaze = new THREE.Vector3(0,0,-1).applyEuler(rotation)
 assert(gaze.angleTo(center.clone().sub(position))<.035,'the camera sees Commerce during the orbit')
 assert(Math.abs(THREE.MathUtils.radToDeg(rotation.x)+30)<.5,'view tilts down by thirty degrees on the raised leg')
 flightPose(COMMERCE_ARC_END - 0.27,mobile?14:6,position,rotation,mobile)
 const camera = new THREE.PerspectiveCamera(45,mobile?390/844:1.6,.1,600)
 camera.position.copy(position)
 camera.rotation.copy(rotation)
 camera.updateMatrixWorld()
 const rearFraming = center.clone().project(camera)
 assert(position.z<center.z&&Math.abs(rearFraming.x)<.9&&Math.abs(rearFraming.y)<.9,
  'the far side of Commerce is visible before the exit')

 const homeDistance = mobile ? 14 : 8.48
 const ring = RINGED_PLANET_PLACEMENT
 flightPose(RINGED_PLANET_VIEW_TIME,homeDistance,position,rotation,mobile)
 assert(position.y<ring.y,'pass the belt from below the center of the ringed planet')
 center.set(mobile?ring.mobileX:ring.desktopX,ring.y,ring.z).sub(position)
 assert(gaze.set(0,0,-1).applyEuler(rotation).angleTo(center)<1e-7,'look at the ringed planet before turning towards C3')
 flightPose(beltClimbStart,homeDistance,position,rotation,mobile)
 let climbHeight = position.y
 for(let frame=1;frame<=150;frame++) {
  flightPose(beltClimbStart+frame/60,homeDistance,position,rotation,mobile)
  assert((position.y-climbHeight)*60<16,'gain height without a sudden climb')
  climbHeight = position.y
 }
 flightPose(LANDING_LEVEL_START,homeDistance,position,rotation,mobile)
 assert(Math.abs(THREE.MathUtils.radToDeg(rotation.x) + (mobile ? 21 : 25)) < 1e-9,
  'retain the descent angle before leveling out')
 flightPose(LANDING_START,homeDistance,position,rotation,mobile)
 let previousDistance = position.length()
 let previousHeight = position.y
 for(let frame=1;frame<=120;frame++) {
  const time = THREE.MathUtils.lerp(LANDING_START,FLIGHT_DURATION,frame/120)
  flightPose(time,homeDistance,position,rotation,mobile)
  gaze.set(0,0,-1).applyEuler(rotation)
  if (time >= LANDING_LEVEL_START) {
   assert(gaze.angleTo(center.copy(position).negate())<1e-7,'keep C3 centered once the camera has tilted down')
  }
  assert(position.y<=previousHeight+1e-9,'descend without any late climb')
  assert(position.length()<previousDistance,'keep closing in until HOME')
  previousDistance = position.length()
  previousHeight = position.y
 }
}
function velocity(t){return sample(t+.0001).sub(sample(t-.0001)).multiplyScalar(5000)}
function acceleration(t){
 const step=.000025
 return sample(t+step).add(sample(t-step)).addScaledVector(sample(t),-2).multiplyScalar(1/step**2)
}
assert(velocity(3).length()>velocity(1).length(),'accelerates before the planet pass')
assert(velocity(LANDING_LEVEL_START + 0.14).length()<velocity(blinkApproach).length(),'brake near home')
for(const t of [1.8,2.8,3.0,COMMERCE_ARC_START,COMMERCE_ARC_END,COMMERCE_ARC_END + 1.65,COMMERCE_ARC_END + 2.35,blinkApproach,RINGED_PLANET_VIEW_TIME,LANDING_START,LANDING_LEVEL_START - 0.21,FLIGHT_DURATION]) {
 assert(velocity(t-.0001).distanceTo(velocity(t+.0001))<.1,'continuous velocity at joins')
 assert(acceleration(t-.000075).distanceTo(acceleration(t+.000075))<.85,'continuous acceleration through each turn')
}
for(const [width,height] of [[1440,900],[390,844],[320,568],[844,390]]) {
 const e=fixture(width/height,width),intro=e.intro
 intro.start()
 const planet = e.world.planetCore
 assert(!planet.group.visible,'the planet is hidden during the flight')
 intro.apply(RINGED_PLANET_VIEW_TIME)
 assert(!planet.group.visible && planet.homeSign.opacity===0,'C3 stays hidden while the camera looks at the ringed planet')
 intro.apply(LANDING_START)
 assert.equal(planet.reveal,1,'C3 is fully lit at the start of the final descent')
 assert.equal(planet.homeSign.opacity,1,'the sign is rendered with the planet')
 const camera = e.camera.instance
 const clip = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
 const frustum = new THREE.Frustum().setFromProjectionMatrix(clip)
 const c3 = new THREE.Sphere(new THREE.Vector3(),planet.framingRadius)
 assert(!frustum.intersectsSphere(c3) && c3.center.clone().project(camera).y < -1,
  'all of C3 starts below the bottom edge')
 intro.apply((LANDING_START + LANDING_LEVEL_START) / 2)
 frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
 assert(frustum.intersectsSphere(c3),'C3 enters the view during descent')
 intro.apply(FLIGHT_DURATION)
 const finalPosition = e.camera.instance.position.clone()
 const finalOrientation = e.camera.instance.quaternion.clone()
 for(let frame=0;frame<=Math.ceil(FLIGHT_DURATION/.016);frame++) {intro.update();assert(e.camera.instance.position.toArray().every(Number.isFinite))}
 assert(e.ready&&intro.done&&!intro.active)
 assert.equal(e.world.planetCore.homeSign.opacity,1,'the sign is fully visible at HOME')
 assert.equal(e.camera.instance.fov,45)
 assert(e.camera.instance.position.distanceTo(finalPosition)<1e-9)
 assert(e.camera.instance.quaternion.angleTo(finalOrientation)<1e-7,'no rotation jump at HOME')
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
assert(reduced.world.planetCore.group.visible && reduced.world.planetCore.reveal===1,'skipping shows the planet immediately')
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
assert.equal(frames,3)
assert(!skyVisible&&!world.planetCore.group.visible&&!world.stars.points.visible)
assert(!world.passingStars.group.visible)
assert(!warmup.intro.active&&!warmup.ready,'HOME warmup does not start the experience')
console.log('Flight: continuous route, elevated descent, 4 viewports, pause, resize, Escape, reduced motion, HOME warmup, exact handoff and disposal passed.')

