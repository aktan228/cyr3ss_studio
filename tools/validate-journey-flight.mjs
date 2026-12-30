import assert from 'node:assert/strict'
import * as THREE from 'three'
import { createJourneyPath, journeyPose, arrivalDistance, VISIT_STOPS } from '../src/Experience/JourneyPath.js'
import JourneyFlight, { advanceJourney } from '../src/Experience/JourneyFlight.js'

for (const aspect of [1.6, 390/844, 844/390]) for (const rolled of [false, true]) {
  const camera = new THREE.PerspectiveCamera(45, aspect, .1, 600)
  camera.position.set(0, 0, aspect < 1 ? 14 : 8.5)
  if (rolled) { camera.position.applyEuler(new THREE.Euler(.4, 1.2, .2)); camera.up.set(.2, 1, .3).normalize() }
  camera.lookAt(0, 0, 0)
  const route = createJourneyPath({instance:camera, focus:new THREE.Vector3(), distance:camera.position.length()})
  const flight = new JourneyFlight(), focus = new THREE.Vector3()
  const sample = (p, reduced=false) => {
    journeyPose(route,p,camera.position,focus,camera.up)
    camera.lookAt(focus)
    flight.apply(route,p,camera,reduced)
    return {position:camera.position.clone(), quaternion:camera.quaternion.clone(), fov:camera.fov}
  }
  let clearance=Infinity, maxFov=45
  for(let i=0;i<=10000;i++) {
    const p=i/10000, pose=sample(p)
    assert([...pose.position.toArray(),...pose.quaternion.toArray()].every(Number.isFinite))
    assert(Math.abs(pose.quaternion.length()-1)<1e-9)
    maxFov=Math.max(maxFov,pose.fov)
    assert(pose.fov >= 45 && pose.fov <= 47.27)
    if (p <= .26 || p >= .896) assert.equal(pose.fov,45)
    if(p>=.4) clearance=Math.min(clearance,...route.targets.map(t=>pose.position.distanceTo(t)))
    if(p>=.896) {
      const base=new THREE.Vector3();journeyPose(route,p,base,new THREE.Vector3(),new THREE.Vector3())
      assert(pose.position.distanceTo(base)<1e-9,'vertical dive and front arc remain exact')
    }
  }
  assert(clearance>1.6,`camera clearance ${clearance}`)
  const scale = 1 - .42 * route.portrait
  assert(Math.abs(maxFov - (45 + 1.85 * scale)) < 1e-6)
  for (const [p, gain] of [[.38,.85],[.6,1.15],[.75,1.85],[.848,.85]]) {
    assert(Math.abs(sample(p).fov - (45 + gain * scale)) < 1e-6)
    assert.equal(sample(p,true).fov,45)
  }
  flight.velocity = -2.45
  flight.updateLens(1/60,false)
  assert(sample(.75).fov > maxFov && sample(.75).fov < maxFov + .42)
  flight.updateLens(1/60,true)
  assert.equal(flight.lensLoad,0)
  for(const stop of VISIT_STOPS) {
    const before=sample(Math.max(0,stop-1e-7)), exact=sample(stop), after=sample(Math.min(1,stop+1e-7))
    assert.equal(exact.fov,45)
    assert(before.position.distanceTo(after.position)<.001,'continuous stop position')
    assert(before.quaternion.angleTo(after.quaternion)<.001,'continuous stop orientation')
    const reduced=sample(stop,true)
    assert(reduced.position.distanceTo(exact.position)<1e-9)
    assert(reduced.quaternion.angleTo(exact.quaternion)<1e-7)
  }
  sample(.38);const distance=arrivalDistance({instance:camera});camera.fov=45
  assert.equal(arrivalDistance({instance:camera}),distance,'resize framing independent of flight FOV')
  console.log({aspect,rolled,clearance,maxFov})
}
for(const stops of [VISIT_STOPS,[...VISIT_STOPS].reverse()]) {
  let p=stops[0]
  for(const target of stops.slice(1)) {
    let frames=0;const start=p
    while(p!==target && frames<1000) {
      const previous=p;p=advanceJourney(p,target,1/60);frames++
      assert((p-previous)*(target-start)>=0,'monotonic forward/reverse')
      assert(p>=Math.min(start,target)&&p<=Math.max(start,target),'no overshoot')
    }
    assert.equal(p,target);assert(frames>150&&frames<400,'flight has time to accelerate and settle')
    if (Math.min(start,target)===.8) assert(frames<210,'Instagram leg settles within 3.5 seconds both ways')
  }
}
assert(advanceJourney(0,1/3600,.016)>0,'tiny input leaves home')
assert.equal(advanceJourney(.7,.7,.016),.7,'no autoplay')
assert.equal(advanceJourney(.3,.8,0),.3,'paused clock')
assert.equal(advanceJourney(.3,1,.016,true),1,'reduced motion immediate')
// Reverse during flight and preserve the small amount of forward motion
// needed to brake. The next frames should turn back without overshooting.
for (const hz of [30, 60, 144]) {
  const motion = { velocity: 0 }
  let p = .5
  for (let i = 0; i < hz; i++) p = advanceJourney(p, .7, 1 / hz, false, motion)
  assert(motion.velocity > 0 && p < .7)
  const before = p
  p = advanceJourney(p, .5, 1 / 144, false, motion)
  assert(p > before && motion.velocity > 0, 'retargeting retains forward momentum briefly')
  for (let i = 0; i < hz * 4 && p !== .5; i++) {
    p = advanceJourney(p, .5, 1 / hz, false, motion)
    assert(p >= .5 && p < .7)
  }
  assert.equal(p, .5)
  assert.equal(motion.velocity, 0)
}
console.log('PASS: cinematic clearance, stop continuity, FOV reset, exact vertical arrival, pacing both ways, pause and reduced motion.')
