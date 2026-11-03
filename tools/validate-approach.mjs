import assert from 'node:assert/strict'
import * as THREE from 'three'
import Navigation from '../src/Experience/SceneNavigation.js'
import Camera from '../src/Experience/Camera.js'
import { approachProgress } from '../src/Experience/JourneyInput.js'
import { VISIT_STOPS } from '../src/Experience/JourneyPath.js'

const element=()=>({disabled:false,dataset:{},style:{setProperty(){}},addEventListener(){},removeEventListener(){},setAttribute(){},removeAttribute(){}})
function setup(aspect) {
  const rail=element();rail.querySelectorAll=()=>Array.from({length:6},element)
  const nodes={'.world-route':rail,'#scroll-hint':element(),'#world-status':element()}
  globalThis.document={hidden:false,body:{dataset:{}},querySelector:s=>nodes[s]}
  globalThis.window={addEventListener(){},removeEventListener(){}}
  globalThis.matchMedia=()=>({matches:false})
  const camera=Object.assign(Object.create(Camera.prototype),{
    instance:new THREE.PerspectiveCamera(45,aspect,.1,600),focus:new THREE.Vector3(),
    distance:8.5,targetDistance:8.5,angularVelocity:{x:0,y:0},friction:.94,isDragging:false,
    homeQuaternion:new THREE.Quaternion().setFromEuler(new THREE.Euler(-.12,2.15,0,'YXZ')),
  })
  camera.orbitQuaternion=camera.homeQuaternion.clone();camera.updateCameraTransform()
  const e={ready:true,camera,canvas:element(),sizes:{height:900,width:900*aspect},time:{delta:16},
    intro:{fitCamera:()=>camera.updateCameraTransform()},world:{
      planetCore:{group:{},setFlightAxis(){},setShardTargets(){},setBurstTargets(){},setFracture(){}},
      iceAsteroid:{group:{},setTarget(){}},instagram:{setTarget(){}},stars:{setReveal(){}},nebula:{setReveal(){}},
    }}
  e.navigation=new Navigation(e);camera.experience=e
  return e
}
for(let i=1;i<VISIT_STOPS.length;i++) {
  const a=VISIT_STOPS[i-1],b=VISIT_STOPS[i],span=b-a,delta=span*.001
  const cruise=approachProgress(a+span*.5,delta)-(a+span*.5)
  const near=approachProgress(b-span*.01,delta)-(b-span*.01)
  assert(near>0 && near<cruise*.4,'forward approach slows without trapping input')
  const backCruise=(a+span*.5)-approachProgress(a+span*.5,-delta)
  const backNear=(a+span*.01)-approachProgress(a+span*.01,-delta)
  assert(backNear>0 && backNear<backCruise*.4,'reverse approach slows')
  assert.equal(approachProgress(b-span*.01,span),b,'large input catches stop')
  assert.equal(approachProgress(a+span*.01,-span),a)
}
for(const aspect of [1.6,390/844,844/390]) for(const progress of [.44,.67,.78,.89,.975]) {
  const e=setup(aspect),nav=e.navigation,camera=e.camera
  nav.select(progress,true);nav.update()
  const p=camera.instance.position.clone(),q=camera.instance.quaternion.clone()
  assert(nav.beginInspection(),'unfinished approach can be inspected')
  camera.update()
  assert(p.distanceTo(camera.instance.position)<1e-8,'inspection handoff preserves camera position')
  assert(q.angleTo(camera.instance.quaternion)<1e-7,'inspection handoff preserves framing')
  camera.applyOrbitRotation(.35,-.13);camera.updateCameraTransform()
  assert(p.distanceTo(camera.instance.position)>.1,'real orbit works away from exact stops')
  const inspected=camera.instance.position.clone(),inspectedRotation=camera.instance.quaternion.clone()
  nav.select(progress+1e-8,true);nav.update()
  assert(inspected.distanceTo(camera.instance.position)<.002,'resuming scroll has no position snap')
  assert(inspectedRotation.angleTo(camera.instance.quaternion)<.001,'resuming scroll has no angle snap')
  const held=camera.instance.position.clone()
  for(let i=0;i<60;i++)nav.update()
  assert.equal(nav.progress,progress+1e-8,'no automatic alignment/travel')
  assert(held.distanceTo(camera.instance.position)<1e-8)
  const stop=VISIT_STOPS.find(p=>p>progress)
  for(let i=0;i<200;i++){nav.advance(.01);nav.update()}
  assert.equal(nav.progress,stop);assert.equal(nav.transitioning,false)
  assert.equal(nav.inspectionRejoin.active,false,'rejoins canonical pose at stop')
  assert(camera.focus.distanceTo(nav.route.targets[VISIT_STOPS.indexOf(stop)-1])<1e-8)
  nav.destroy()
}
// Reverse while still returning from an inspected view.
const e=setup(1.6),nav=e.navigation,camera=e.camera
nav.select(.67,true);nav.update();nav.beginInspection();camera.applyOrbitRotation(.3,.1);camera.updateCameraTransform()
nav.advance(.005);nav.update();nav.inputStopHeld=false
for(let i=0;i<200;i++){nav.advance(-.01);nav.update()}
assert.equal(nav.progress,.5);assert.equal(nav.inspectionRejoin.active,false)
const before=camera.instance.position.clone();camera.updateCameraTransform()
assert(before.distanceTo(camera.instance.position)<1e-8,'reverse orbit handoff has no jump')
nav.destroy()
console.log('PASS: approach braking forward/reverse, finite reachable stops, inspection at 5 unfinished approaches × 3 aspects, no handoff/resume snap, no autoplay and reversal during rejoin.')
