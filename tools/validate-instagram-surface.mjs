import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as THREE from 'three'
import Surface,{lunarSurfaceHeight} from '../src/Experience/World/InstagramPlanetSurface.js'
import {createJourneyPath,arrivalDistance} from '../src/Experience/JourneyPath.js'

// Read the actual HOME GLB positions/indices, without a browser image loader.
const glb=fs.readFileSync(new URL('../public/models/planet-runtime.glb',import.meta.url))
const jsonLength=glb.readUInt32LE(12),data=JSON.parse(glb.subarray(20,20+jsonLength).toString()),binary=20+jsonLength+8
const node=data.nodes.find(n=>n.name==='Imported_Planet'),primitive=data.meshes[node.mesh].primitives[0]
const array=index=>{
  const a=data.accessors[index],v=data.bufferViews[a.bufferView],offset=binary+(v.byteOffset||0)+(a.byteOffset||0)
  const Type={5126:Float32Array,5123:Uint16Array,5125:Uint32Array}[a.componentType]
  const size={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type]
  const buffer=glb.subarray(offset,offset+a.count*size*Type.BYTES_PER_ELEMENT)
  return new THREE.BufferAttribute(new Type(buffer.buffer.slice(buffer.byteOffset,buffer.byteOffset+buffer.byteLength)),size)
}
const geometry=new THREE.BufferGeometry().setAttribute('position',array(primitive.attributes.POSITION))
geometry.setAttribute('normal',array(primitive.attributes.NORMAL));geometry.setIndex(array(primitive.indices))
const texture=new THREE.DataTexture(new Uint8Array([255,255,255,255]),1,1)
const material=new THREE.MeshStandardMaterial({map:texture,emissive:0x0088ff,emissiveIntensity:.5})
const source=new THREE.Mesh(geometry,material);source.visible=false
let sharedDisposed=0
for(const resource of [geometry,texture,material])resource.addEventListener('dispose',()=>sharedDisposed++)
for(const aspect of [1440/900,390/844,844/390]) {
  const camera=new THREE.PerspectiveCamera(45,aspect,.1,600)
  camera.position.set(0,0,8.5);camera.lookAt(0,0,0);camera.updateMatrixWorld()
  const route=createJourneyPath({instance:camera,focus:new THREE.Vector3(),distance:8.5})
  const parent=new THREE.Group()
  parent.position.copy(route.targets[3]);parent.scale.setScalar(.72)
  parent.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(route.approachDirections[3],new THREE.Vector3(),route.up))
  const surface=new Surface(parent,source,{narrow:aspect<1})
  assert.notEqual(surface.mesh.geometry,source.geometry,'The close-up has its own dense terrain')
  assert.equal(surface.mesh.geometry.attributes.position.count,(aspect<1?145:225)**2)
  for(const attr of Object.values(surface.mesh.geometry.attributes))assert.ok(attr.array.every(Number.isFinite))
  assert.equal(surface.mesh.material.emissive.getHex(),material.emissive.getHex(),'Terrain inherits HOME crack colour')
  assert.equal(surface.mesh.material.map.wrapS,THREE.RepeatWrapping,'Close-up ground repeats its maps')
  assert.notEqual(surface.mesh.material,material)
  assert.notEqual(surface.mesh.material.map,texture)
  assert.equal(surface.mesh.material.map.image,texture.image,'HOME colour image is used on the ground')
  assert.equal(surface.mesh.material.normalMap,null,'A sphere atlas normal map must not be tiled on planar terrain')
  const shader={vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader,uniforms:{}}
  surface.mesh.material.onBeforeCompile(shader,{})
  assert.ok(shader.fragmentShader.includes('sampleHomeGround(map,vGround.xz)'))
  assert.ok(shader.fragmentShader.includes('sampleHomeGround(emissiveMap,vGround.xz)'))
  assert.ok(shader.fragmentShader.includes('textureGrad(atlas'),'Folded tile seams use explicit gradients')
  assert.ok(shader.fragmentShader.includes('sampledDiffuseColor.rgb=mix(stoneFallback'),'Black atlas samples receive stone colour')
  assert.equal(surface.rocks.count,aspect<1?50:110)
  assert.ok(Math.abs(lunarSurfaceHeight(0,0)+1.43)<1e-8)
  surface.update(1);parent.updateMatrixWorld(true)
  assert.equal(surface.group.visible,true)
  const worldUp=new THREE.Vector3(0,1,0).transformDirection(parent.matrixWorld)
  const origin=new THREE.Vector3(0,10,0).applyMatrix4(parent.matrixWorld)
  const ray=new THREE.Raycaster(origin,worldUp.clone().negate())
  const hit=ray.intersectObject(surface.mesh,false)[0]
  assert.ok(hit)
  const ground=parent.worldToLocal(hit.point.clone())
  assert.ok(Math.abs(ground.y+1.43)<1e-5,'The lunar terrain touches the logo support plane')
  const eye=parent.worldToLocal(route.positions.at(-1).clone())
  // This optional terrain is no longer the arrival target. The live route
  // centres the floating sign, directly in front of the camera.
  assert.ok(eye.z>0 && Math.hypot(eye.x,eye.y)<1e-8,'The final camera faces the centre of SOCIALS head-on')
  assert.ok(Math.abs(eye.y-ground.y-1.43)<1e-5,'The legacy ground stays one logo height below the sight line')
  assert.ok(Math.abs(route.positions.at(-1).distanceTo(route.targets[3])-arrivalDistance({instance:camera}))<1e-8)
  const before=surface.mesh.position.clone()
  surface.update(.9);assert.equal(surface.group.visible,false)
  surface.update(1);assert.ok(surface.mesh.position.equals(before),'The surface stays fixed, independent of HOME spin')
  surface.destroy();assert.equal(parent.children.length,0)
}
assert.equal(sharedDisposed,0,'Social terrain cannot dispose HOME geometry, textures or material')
assert.equal(source.visible,false)
assert.equal(source.scale.x,1)
geometry.dispose();material.dispose();texture.dispose()
console.log('PASS: lunar topology, tiled HOME maps, preserved crack colour, landing support, frontal SOCIALS framing, narrow budgets, visibility and HOME asset preservation.')
