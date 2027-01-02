import assert from 'node:assert/strict'
import * as THREE from 'three'
import Navigation from '../src/Experience/SceneNavigation.js'
import Camera from '../src/Experience/Camera.js'
import { approachProgress, ASTEROID_CLEARANCE_MIN } from '../src/Experience/JourneyInput.js'
import { VISIT_STOPS } from '../src/Experience/JourneyPath.js'

const element=()=>({disabled:false,dataset:{},style:{setProperty(){}},addEventListener(){},removeEventListener(){},setAttribute(){},removeAttribute(){}})
function setup(aspect) {
  const rail=element();rail.querySelectorAll=()=>Array.from({length:5},element)
  const nodes={'.world-route':rail,'#scroll-hint':element(),'#world-status':element()}
  globalThis.document={hidden:false,body:{dataset:{}},querySelector:s=>nodes[s]}
  globalThis.window={addEventListener(){},removeEventListener(){}}
  globalThis.matchMedia=()=>({matches:false})
  const camera=Object.assign(Object.create(Camera.prototype),{
    instance:new THREE.PerspectiveCamera(45,aspect,.1,600),focus:new THREE.Vector3(),
    axis:new THREE.Vector3(),rotation:new THREE.Quaternion(),
    distance:8.5,targetDistance:8.5,angularVelocity:{x:0,y:0},friction:.94,isDragging:false,
    homeQuaternion:new THREE.Quaternion().setFromEuler(new THREE.Euler(-.12,2.15,0,'YXZ')),
  })
  camera.orbitQuaternion=camera.homeQuaternion.clone();camera.updateCameraTransform()
  const e={ready:true,camera,canvas:element(),sizes:{height:900,width:900*aspect},time:{delta:16},
    intro:{fitCamera:()=>camera.updateCameraTransform()},world:{
      planetCore:{group:{},setShardRoute(){},setFracture(){}},
      instagram:{setTarget(){}},stars:{setReveal(){}},nebula:{setReveal(){}},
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
for(const aspect of [1.6,390/844,844/390]) for(const progress of [.44,.67,.78,.94,.975]) {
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

// Extreme-orbit clearance stress test: spinning 180° behind any asteroid never clips through it on scroll.
for (const stop of [.5, .7, .8]) {
  for (const yaw of [-Math.PI, -2 * Math.PI / 3, -Math.PI / 3, Math.PI / 3, 2 * Math.PI / 3, Math.PI]) {
    for (const pitch of [-0.8, 0, 0.8]) {
      for (const dir of [1, -1]) {
        const ctx = setup(1.6), n = ctx.navigation, cam = ctx.camera
        n.select(stop, true); n.update()
        assert(n.beginInspection())
        cam.applyOrbitRotation(yaw, pitch); cam.updateCameraTransform()
        n.stepScroll(dir)
        const prevPos = cam.instance.position.clone()
        const prevQuat = cam.instance.quaternion.clone()
        let prevStep = 0
        let totalAngle = 0
        for (let frame = 0; frame < 400 && n.transitioning; frame++) {
          n.update()
          const stepDist = cam.instance.position.distanceTo(prevPos)
          totalAngle += cam.instance.quaternion.angleTo(prevQuat)
          prevQuat.copy(cam.instance.quaternion)
          if (frame > 0) {
            assert(Math.abs(stepDist - prevStep) < 0.85,
              `Camera snapped wildly at stop ${stop}, yaw ${yaw}, pitch ${pitch}, dir ${dir}: ${prevStep} -> ${stepDist}`)
          }
          prevStep = stepDist
          prevPos.copy(cam.instance.position)
          if (!n.route) break
          for (const target of n.route.targets.slice(0, 3)) {
            assert(cam.instance.position.distanceTo(target) >= ASTEROID_CLEARANCE_MIN - 1e-5,
              `Camera clipped asteroid at stop ${stop}, yaw ${yaw}, pitch ${pitch}, dir ${dir}`)
          }
        }
        // Flying from Asteroid 3 to Instagram C2-blends onto the canonical
        // overhead dive (3.07 rad on its own) while smoothly unwinding up to a
        // full 180° behind-asteroid orbit, never snapping or clipping.
        const angleBudget = stop === 0.8 && dir === 1 ? Math.PI + 2.6 : Math.PI + 0.05
        assert(totalAngle <= angleBudget,
          `Camera spun more than allowed (${totalAngle.toFixed(2)} rad) at stop ${stop}, yaw ${yaw}, pitch ${pitch}, dir ${dir}`)
        assert.equal(n.transitioning, false)
        n.destroy()
      }
    }
  }
}
console.log('PASS: approach braking forward/reverse, finite reachable stops, inspection at 5 unfinished approaches × 3 aspects, no handoff/resume snap, no autoplay, reversal during rejoin, and extreme-orbit asteroid clearance.')
