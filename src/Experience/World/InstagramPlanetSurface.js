import * as THREE from 'three'

const smooth=(a,b,x)=>{const t=THREE.MathUtils.clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)}
const hash=(x,z)=>{const v=Math.sin(x*127.1+z*311.7)*43758.5453;return v-Math.floor(v)}
function noise(x,z){
  const ix=Math.floor(x),iz=Math.floor(z),fx=x-ix,fz=z-iz,sx=fx*fx*(3-2*fx),sz=fz*fz*(3-2*fz)
  return THREE.MathUtils.lerp(THREE.MathUtils.lerp(hash(ix,iz),hash(ix+1,iz),sx),THREE.MathUtils.lerp(hash(ix,iz+1),hash(ix+1,iz+1),sx),sz)*2-1
}
let seed=91273
const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
const craters=[]
for(let i=0;i<65;i++){
  const x=(random()-.5)*100,z=(random()-.7)*100,r=.65+random()**2*5.2
  if(Math.hypot(x,z)<r+2.4)continue
  craters.push({x,z,r,depth:r*(.12+random()*.08)})
}
function relief(x,z){
  let y=noise(x*.08,z*.08)*.15+noise(x*.55,z*.55)*.045+noise(x*2,z*2)*.008
  for(const c of craters){
    const q=Math.hypot(x-c.x,z-c.z)/c.r
    if(q<1.6)y+=c.depth*(-(1-smooth(0,1,q))+.38*Math.exp(-(((q-1)/.14)**2)))
  }
  return y
}
const datum=relief(0,0)
export function lunarSurfaceHeight(x,z){return -1.43-(x*x+z*z)/1200+relief(x,z)-datum}

const grain=/* glsl */`
float moonHash(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
float moonNoise(vec3 p){
  vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(mix(moonHash(i),moonHash(i+vec3(1,0,0)),f.x),mix(moonHash(i+vec3(0,1,0)),moonHash(i+vec3(1,1,0)),f.x),f.y),mix(mix(moonHash(i+vec3(0,0,1)),moonHash(i+vec3(1,0,1)),f.x),mix(moonHash(i+vec3(0,1,1)),moonHash(i+vec3(1,1,1)),f.x),f.y),f.z)*2.-1.;
}
`
export default class InstagramPlanetSurface {
  constructor(parent,source,{narrow=false}={}) {
    this.group=new THREE.Group();this.group.name='Instagram_Lunar_Surface';parent.add(this.group)
    this.materials=[];this.textures=[];this.reveal={value:0}
    if(!source?.isMesh)return
    const segments=narrow?144:224,extent=140
    const geometry=new THREE.PlaneGeometry(2,2,segments,segments)
    geometry.rotateX(-Math.PI/2)
    const position=geometry.attributes.position
    const spread=v=>Math.sign(v)*Math.abs(v)**1.65*extent
    for(let i=0;i<position.count;i++){
      const x=spread(position.getX(i)),z=spread(position.getZ(i))
      position.setXYZ(i,x,lunarSurfaceHeight(x,z),z)
      geometry.attributes.uv.setXY(i,x*.18,z*.18)
    }
    geometry.computeVertexNormals();geometry.computeBoundingSphere()
    const original=Array.isArray(source.material)?source.material[0]:source.material
    const material=original.clone()
    material.transparent=true;material.opacity=0;material.roughness=Math.max(.85,material.roughness);material.metalness=Math.min(.08,material.metalness)
    material.emissiveIntensity=(original.userData.revealEmission??original.emissiveIntensity)*.6
    material.normalMap=null;material.roughnessMap=null;material.metalnessMap=null;material.aoMap=null
    for(const name of ['map','emissiveMap']){
      if(!material[name])continue
      const texture=material[name].clone()
      texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.anisotropy=Math.max(4,texture.anisotropy)
      texture.needsUpdate=true;material[name]=texture;this.textures.push(texture)
    }
    // HOME uses an island atlas, not a seamless image. Sample an interior facet
    // and fold tile coordinates inside it; never repeat the black atlas gutters.
    const originalCompile=original.onBeforeCompile
    this.materials=[material]
    material.onBeforeCompile=(shader,renderer)=>{
      originalCompile.call(material,shader,renderer)
      shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vGround;')
      shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvGround=position;')
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vGround;\n'+grain+`
vec2 homeGroundUv(vec2 p){
  vec2 q=fract(p*.18);
  if(q.x+q.y>1.)q=1.-q;
  q=q*.88+vec2(.04);
  return vec2(.09,.55)+q.x*(vec2(.02,.675)-vec2(.09,.55))+q.y*(vec2(.16,.675)-vec2(.09,.55));
}
vec4 sampleHomeGround(sampler2D atlas,vec2 p){
  // Explicit gradients avoid sampling black atlas gutters at folded tile seams.
  return textureGrad(atlas,homeGroundUv(p),dFdx(p)*.022,dFdy(p)*.022);
}
`)
      const mapChunk=THREE.ShaderChunk.map_fragment
        .replace('texture2D( map, vMapUv )','sampleHomeGround(map,vGround.xz)')
        .replace('diffuseColor *= sampledDiffuseColor;',`
          float valid=smoothstep(.01,.06,max(sampledDiffuseColor.r,max(sampledDiffuseColor.g,sampledDiffuseColor.b)));
          vec3 stoneFallback=vec3(.25+moonNoise(vGround*2.)*.035);
          sampledDiffuseColor.rgb=mix(stoneFallback,sampledDiffuseColor.rgb,valid);
          diffuseColor *= sampledDiffuseColor;
        `)
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',mapChunk)
        .replace('#include <emissivemap_fragment>',THREE.ShaderChunk.emissivemap_fragment)
        .replace(/texture2D\(\s*emissiveMap,\s*vEmissiveMapUv\s*\)/g,'sampleHomeGround(emissiveMap,vGround.xz)')
      shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        float footprint=max(length(dFdx(vGround)),length(dFdy(vGround)));
        float broad=moonNoise(vGround*.45);
        float grit=moonNoise(vGround*18.)*(1.-smoothstep(.025,.14,footprint));
        float dust=moonNoise(vGround*85.)*(1.-smoothstep(.006,.035,footprint));
        diffuseColor.rgb*=.78+broad*.12+grit*.07+dust*.035;
      `)
      shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        float microHeight=(moonNoise(vGround*18.)*.009+moonNoise(vGround*75.)*.002)*(1.-smoothstep(.02,.12,footprint));
        vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition);
        vec3 r1=cross(sy,normal),r2=cross(normal,sx);
        float det=dot(sx,r1);
        normal=normalize(max(abs(det),.000000001)*normal-sign(det)*(dFdx(microHeight)*r1+dFdy(microHeight)*r2));
      `)
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        float groundRadius=length(vGround.xz);
        outgoingLight*=1.-.18*exp(-groundRadius*groundRadius/1.1);
        outgoingLight=mix(outgoingLight,vec3(.012,.02,.032),smoothstep(85.,150.,groundRadius)*.7);
        #include <opaque_fragment>
      `)
    }
    material.customProgramCacheKey=()=> 'instagram-atlas-safe-ground-v3'
    this.mesh=new THREE.Mesh(geometry,material);this.mesh.name='Detailed_Lunar_Regolith';this.group.add(this.mesh)
    const rockGeometry=new THREE.IcosahedronGeometry(1,0)
    const rockMaterial=new THREE.MeshStandardMaterial({color:0x77756f,roughness:1,metalness:0,transparent:true,opacity:0})
    this.materials.push(rockMaterial)
    this.rocks=new THREE.InstancedMesh(rockGeometry,rockMaterial,narrow?50:110)
    this.rocks.name='Lunar_Surface_Pebbles';this.group.add(this.rocks)
    const object=new THREE.Object3D()
    for(let i=0;i<this.rocks.count;i++){
      const x=(hash(i,71)-.5)*26,z=(hash(i,93)-.35)*32,size=.025+hash(i,117)*.065
      object.position.set(x,lunarSurfaceHeight(x,z)+size*.3,z)
      object.rotation.set(hash(i,4)*3,hash(i,5)*6,hash(i,6)*3)
      object.scale.set(size,size*.65,size*.8);object.updateMatrix();this.rocks.setMatrixAt(i,object.matrix)
    }
    this.rocks.instanceMatrix.needsUpdate=true
    this.group.visible=false
  }
  update(progress){
    const reveal=THREE.MathUtils.smoothstep(progress,.9,.97)
    this.reveal.value=reveal;this.group.visible=!!this.mesh && reveal>.001
    this.materials.forEach(material=>{material.opacity=reveal})
  }
  destroy(){
    this.group.removeFromParent();this.mesh?.geometry.dispose();this.rocks?.geometry.dispose();this.rocks?.dispose()
    this.materials.forEach(material=>material.dispose())
    this.textures.forEach(texture=>texture.dispose())
  }
}
