import assert from 'node:assert/strict'
import * as THREE from 'three'
import fs from 'node:fs'
import Platform,{PLATFORM_STONE_TEXTURE,platformOuterScale} from '../src/Experience/World/InstagramFloatingPlatform.js'
const parent=new THREE.Group(),shared={uTime:{value:0},uMotion:{value:1}},platform=new Platform(parent,shared)
const resources=new Map()
for(const mesh of platform.owned){
  for(const attr of Object.values(mesh.geometry.attributes))assert.ok(attr.array.every(Number.isFinite))
  for(const resource of [mesh.geometry,mesh.material])if(!resources.has(resource)){
    resources.set(resource,0);resource.addEventListener('dispose',()=>resources.set(resource,resources.get(resource)+1))
  }
}
const snapshots=[]
for(let i=0;i<=100;i++){
  platform.update(i/100)
  snapshots.push([platform.group.position.y,platform.light.opacity,platform.materials[0].opacity])
}
assert.equal(platform.group.visible,true)
for(let i=100;i>=0;i--){platform.update(i/100);assert.deepEqual([platform.group.position.y,platform.light.opacity,platform.materials[0].opacity],snapshots[i])}
assert.equal(platform.group.visible,false)
shared.uTime.value=10;platform.update(1);const animated=platform.group.position.y
shared.uTime.value=14;platform.update(1);assert.notEqual(platform.group.position.y,animated)
shared.uMotion.value=0;platform.update(1)
assert.equal(platform.group.position.y,-1.9)
assert.equal(Math.abs(platform.group.rotation.x),0)
assert.equal(Math.abs(platform.group.rotation.z),0)
platform.destroy();assert.equal(parent.children.length,0)
assert.ok([...resources.values()].every(count=>count===1))
console.log('PASS: finite platform geometry, reversible reveal, levitation, reduced motion and exactly-once disposal. Visual GPU verification outstanding.')

const grey=new Platform(parent,shared)
assert.equal(grey.deck.material.map,null,'Platform has no HOME texture')
assert.equal(grey.deck.material.emissiveMap,null,'Platform has no blue crack map')
assert.equal(grey.deck.material.emissive.getHex(),0)
const shader={vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader,uniforms:{}}
grey.deck.material.onBeforeCompile(shader,{})
assert.ok(!shader.fragmentShader.includes('deckPulse'),'The deck no longer has a travelling roughness wave')
assert.ok(!shader.fragmentShader.includes('microHeight'),'No high-frequency bump that looks like moving static')
assert.ok(shader.fragmentShader.includes('dFdx(vDeck)'),'Fixed grain fades with screen footprint')
grey.destroy()
console.log('PASS: neutral grey platform, no planet maps, static object-space grain and pixel-footprint filtering.')

let loadedUrl
const generated=new THREE.DataTexture(new Uint8Array([140,140,140,255]),1,1)
const textured=new Platform(parent,shared,{loadTexture:url=>{loadedUrl=url;return generated}})
assert.equal(loadedUrl,PLATFORM_STONE_TEXTURE)
assert.equal(textured.deck.material.map,generated)
assert.equal(textured.deck.material.bumpMap,generated)
assert.equal(generated.colorSpace,THREE.SRGBColorSpace)
assert.equal(generated.wrapS,THREE.MirroredRepeatWrapping)
assert.ok(textured.deck.material.bumpScale<=.01)
const mappedShader={vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader,uniforms:{}}
textured.deck.material.onBeforeCompile(mappedShader,{})
assert.ok(mappedShader.fragmentShader.includes('roughnessFactor=.9+'))
assert.ok(mappedShader.fragmentShader.includes('sampledDiffuseColor.rgb,.18'),'Texture contrast is subdued')
assert.ok(textured.deck.material.bumpScale<=.0015)
assert.ok(textured.materials[1].color.r>.2,'The recessed channel is grey instead of near black')
for(const aspect of [390/844,16/9,2.4,3.2]) {
  textured.fitToView({fov:45,aspect})
  assert.equal(textured.deck.scale.x,platformOuterScale(45,aspect))
  assert.equal(textured.deck.scale.y,1)
  assert.equal(textured.channel.scale.y,textured.deck.scale.x,'Horizontal ring geometry expands in both in-plane axes')
  assert.equal(textured.center.scale.x,1,'The central logo dais keeps its original size')
  const tangent=Math.tan(Math.PI/8),distance=Math.max(4.4,1.5/(tangent*Math.min(1,aspect)*.68))
  const camera=new THREE.PerspectiveCamera(45,aspect,.1,600)
  camera.position.set(0,Math.sin(.07)*distance,Math.cos(.07)*distance);camera.lookAt(0,0,0);camera.updateMatrixWorld()
  parent.scale.setScalar(.72);parent.updateMatrixWorld(true)
  const left=new THREE.Vector3(-3.35,.13,0).applyMatrix4(textured.deck.matrixWorld).project(camera)
  const right=new THREE.Vector3(3.35,.13,0).applyMatrix4(textured.deck.matrixWorld).project(camera)
  assert.ok(right.x-left.x>=1.9,'Outer deck spans at least 95% of the viewport width')
  parent.scale.setScalar(1)
}
let textureFreed=0;generated.addEventListener('dispose',()=>textureFreed++)
textured.destroy();assert.equal(textureFreed,1,'Shared colour/bump texture is disposed once')
const png=fs.readFileSync(new URL('../public'+PLATFORM_STONE_TEXTURE,import.meta.url))
assert.equal(png.subarray(1,4).toString(),'PNG')
assert.ok(png.readUInt32BE(16)>=1024 && png.readUInt32BE(20)>=1024)
console.log('PASS: generated stone asset, sRGB/mirror tiling, small bump, matte roughness and exactly-once texture disposal.')
