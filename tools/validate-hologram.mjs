import path from 'node:path'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
const root = path.resolve(process.argv[2] || path.join(import.meta.dirname, '..'))
const load = file => import(pathToFileURL(path.join(root, file)).href)
const THREE = await load('node_modules/three/build/three.module.js')
const { default: Hologram, hologramLayout, hologramConnector, hitsOutline } = await load('src/Experience/AsteroidHologram.js')
const { asteroidProjects } = await load('src/UI/asteroid-projects.js')
const { buildShardOutlines } = await load('src/Experience/World/ShardOutline.js')
const { createJourneyPath, VISIT_STOPS } = await load('src/Experience/JourneyPath.js')
const samples = [new THREE.BoxGeometry(1.7, 1.5, 1.2), new THREE.BoxGeometry(1.4, 1.9, 1.1), new THREE.BoxGeometry(1.8, 1.5, 1.3)]
samples.forEach((geometry, id) => {
  const params = new THREE.Float32BufferAttribute(new Float32Array(geometry.attributes.position.count * 3), 3)
  for (let i = 0; i < params.count; i++) params.setZ(i, id)
  geometry.setAttribute('fractureParams', params)
})
const centers = samples.map(() => new THREE.Vector3())
const shardOutlines = buildShardOutlines(samples.map(geometry => ({ geometry })), centers)
const rectangle = { projected: [new THREE.Vector2(-10,-5), new THREE.Vector2(10,-5), new THREE.Vector2(10,5), new THREE.Vector2(-10,5)], edges: [0,1,1,2,2,3,3,0] }
assert.match(hologramConnector(0, 0, new THREE.Vector2(40,0), rectangle), /^10,0 .* 40,0$/)
assert.match(hologramConnector(0, 0, new THREE.Vector2(0,-40), rectangle), /^0,-5 .* 0,-40$/)
assert.equal(hologramConnector(0, 0, new THREE.Vector2(4,0), rectangle), '')
const safeLayout = hologramLayout(844, 390, {minX: 144, maxX: 720, minY: 65, maxY: 312},
  {left: 47, right: 47, bottom: 21})
assert(safeLayout.x + safeLayout.width <= 844 - 47)
assert(safeLayout.explore.x >= 47 + 64)
assert(safeLayout.explore.y + safeLayout.explore.height <= 390 - 21 - 48)
const triangle = { projected: rectangle.projected, triangles: [0, 1, 2] }
assert.equal(hitsOutline(5, 0, triangle), true)
assert.equal(hitsOutline(-5, 0, triangle), false)
const offsetBounds = { minX: 100, maxX: 480, minY: 143, maxY: 553 }
const offsetLayout = hologramLayout(1058, 711, offsetBounds)
assert(offsetLayout.x > offsetBounds.maxX, 'The title switches to the side when the asteroid is high in the viewport')
assert(offsetLayout.explore.y > offsetBounds.maxY, 'Explore sits below the displaced asteroid')
for (const [width,height] of [[1440,900],[823,886],[390,844],[320,568],[844,390]]) {
  const nodes = Object.fromEntries(['.holo-panel','.holo-title','.holo-project','.holo-explore','.holo-explore-leader','.holo-leader'].map(key => [key, { style:{}, textContent:'', attrs:{}, handlers:{}, addEventListener(k,v){this.handlers[k]=v}, setAttribute(k,v){this.attrs[k]=v} }]))
  const layer = { hidden: true, style: {}, querySelector: s => nodes[s], setAttribute(){} }
  globalThis.document = { hidden: false, querySelector: () => layer }
  const camera = new THREE.PerspectiveCamera(45,width/height,.1,600)
  camera.position.set(0,0,width<680?14:8.5);camera.lookAt(0,0,0)
  const route = createJourneyPath({ instance: camera, focus: new THREE.Vector3(), distance: camera.position.length() })
  const core = { fractureAsset: new THREE.Group(), motionPreference:{matches:false}, shardOutlines,
    shardAxes: centers.map(() => new THREE.Vector3(0,1,0)),
    fractureUniforms:{uShardTargets:{value:route.targets},uIdleTime:{value:3},
      uShardTurns:{value:centers.map(() => new THREE.Vector4(0,1,0,0))}} }
  const e = { ready:true, sizes:{width,height},camera:{instance:camera},world:{planetCore:core},navigation:{route,progress:.5} }
  const opened = []
  e.explorePanel = { open: (index, opener) => opened.push({ index, opener }) }
  const holo = new Hologram(e)
  for (let i=0;i<3;i++) {
    e.navigation.progress=VISIT_STOPS[i+1]
    camera.position.copy(route.positions[i+2]);camera.lookAt(route.targets[i])
    holo.update()
    assert.equal(layer.hidden,false)
    let prevented = false
    nodes['.holo-explore'].handlers.click({preventDefault(){prevented=true}})
    assert.equal(prevented,true)
    assert.equal(opened.at(-1).index,i,'Explore opens the current asteroid')
    assert.equal(opened.at(-1).opener,nodes['.holo-explore'])
    assert.equal(nodes['.holo-title'].textContent,`ASTEROID 0${i+1}`)
    assert.equal(nodes['.holo-project'].textContent, asteroidProjects[i].title)
    const points=nodes['.holo-leader'].attrs.points.split(/[ ,]/).map(Number)
    assert.ok(points.every(Number.isFinite),'The object connector must have finite coordinates')
    const time = core.fractureUniforms.uIdleTime.value, phase = i * 2.1
    const center = route.targets[i].clone().add(new THREE.Vector3(
      (Math.sin(time*.37+phase)-Math.sin(phase))*.025,
      (Math.sin(time*.51+phase)-Math.sin(phase))*.035,
      (Math.cos(time*.29+phase)-Math.cos(phase))*.018)).project(camera)
    const centerX = (center.x*.5+.5)*width, centerY = (-center.y*.5+.5)*height
    assert.ok(Math.hypot(points[0]-centerX, points[1]-centerY)>20, 'The title connector must not reach the asteroid center')
    const layout=hologramLayout(width,height,{
      minX:width/2-120,maxX:width/2+120,minY:height/2-120,maxY:height/2+120,
    })
    assert.ok(layout.x>=20 && layout.x+layout.width<=width-15)
    const header = height <= 540 ? 68 : 96
    assert.ok(layout.y >= header && layout.y + layout.height <= height / 2)
    if (height <= 540) assert.ok(layout.explore.x >= 64, 'Reserve the compact chapter rail')
    assert.ok(layout.x+layout.width/2>width/2, 'Name panel stays on the right')
    assert.ok(layout.y+layout.height/2<height/2, 'Name panel stays above')
    assert.ok(layout.explore.x+layout.explore.width/2<width/2, 'Explore panel stays on the left')
    assert.ok(layout.explore.y+layout.explore.height/2>height/2, 'Explore panel stays below')
    assert.ok(layout.explore.x>=20 && layout.explore.x+layout.explore.width<=width-15)
    assert.ok(layout.explore.y+layout.explore.height<=height-20)
    const explorePoints=nodes['.holo-explore-leader'].attrs.points.split(/[ ,]/).map(Number)
    assert.ok(explorePoints.every(Number.isFinite))
    assert.ok(Math.hypot(explorePoints[0]-centerX, explorePoints[1]-centerY)>20, 'Explore connector must not reach the center either')
    assert.ok(nodes['.holo-explore'].attrs['aria-label'].includes(`0${i+1}`))
  }
  core.inspectLight = { value: new THREE.Vector4(0, 0, 0, 0) }
  e.time = { delta: 16 }
  e.sizes.pixelRatio = 2
  e.renderer = { instance: { getPixelRatio: () => 1.25 } }
  e.navigation.reducedMotion = { matches: false }
  nodes['.holo-explore'].matches = () => true
  holo.update()
  const light = core.inspectLight.value
  assert.equal(light.z, Math.min(width, height) * 1.25 * .37)
  assert(light.w > 0 && light.w < .58)
  const initial = light.w
  e.navigation.reducedMotion.matches = true
  holo.update()
  assert(light.w < initial)
  let prevented=false
  nodes['.holo-explore'].handlers.click({preventDefault(){prevented=true}})
  assert.equal(prevented,true,'Explore does not jump or navigate')
  e.navigation.progress=.32;holo.update();assert.equal(layer.hidden,true,'No panel during hyper shift')
  e.navigation.progress=.5;camera.position.copy(route.positions[2]);camera.lookAt(route.targets[0])
  holo.update();const before=nodes['.holo-leader'].attrs.points
  camera.position.sub(route.targets[0]).applyAxisAngle(new THREE.Vector3(0,1,0),Math.PI/3).add(route.targets[0])
  camera.lookAt(route.targets[0]);holo.update()
  const rotated=nodes['.holo-leader'].attrs.points
  assert.ok(rotated && rotated.split(' ')[0] !== before.split(' ')[0], 'The contact point moves with the outline during orbit')
  core.fractureUniforms.uIdleTime.value=12;holo.update()
  assert.notEqual(nodes['.holo-leader'].attrs.points,rotated,'The connector tracks bobbing motion')
  camera.lookAt(camera.position.clone().sub(route.targets[0].clone().sub(camera.position)))
  holo.update();assert.equal(layer.hidden,true,'Hide a panel whose object is behind the camera')
  e.navigation.route=null;holo.update();assert.equal(layer.hidden,true)
  console.log(JSON.stringify({width,height,threeObjectPanels:true,connectorTracking:true,hiddenDuringTravel:true}))
}
