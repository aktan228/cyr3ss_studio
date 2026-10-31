import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { TessellateModifier } from 'three/addons/modifiers/TessellateModifier.js'
import { noise } from './InstagramShaders.js'

const vertex=noise+/* glsl */`
attribute vec3 aBary;
attribute vec2 aParticleUv;
attribute float aSeed;
uniform sampler2D uOffset;
uniform float uTime,uReveal,uMotion,uFlow,uStir;
varying vec3 vBary,vRest;
varying float vVisibility;
void main(){
  vec3 off=texture2D(uOffset,aParticleUv).xyz;
  vec3 wobble=livingOffset(position,normal,aSeed,uTime,uStir,uFlow)*uMotion;
  vec3 p=position+normal*.006+off+wobble;
  vBary=aBary;vRest=position;
  // Reveal only as the particle shape completes, and soften the scaffold
  // where cursor motion separates particles from their original surface.
  vVisibility=smoothstep(.72,1.,uReveal)*exp(-length(off)*5.);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
}`
const fragment=/* glsl */`
uniform float uTime,uMotion;
varying vec3 vBary,vRest;
varying float vVisibility;
void main(){
  vec3 width=max(fwidth(vBary),vec3(.00001));
  vec3 edges=smoothstep(vec3(0.),width*1.1,vBary);
  float wire=1.-min(min(edges.x,edges.y),edges.z);
  float phase=dot(vRest,vec3(.7,1.5,.9))-uTime*.65*uMotion;
  float sweep=pow(sin(phase*2.4)*.5+.5,8.);
  float alpha=wire*(.11+sweep*.24)*vVisibility;
  if(alpha<.005)discard;
  gl_FragColor=vec4(mix(vec3(.2,.5,.9),vec3(.6,1.05,1.45),sweep),alpha);
}`

export default class InstagramLattice {
  constructor(parent,uniforms,surfaces,samples,narrow) {
    const modifier=new TessellateModifier(narrow?.23:.16,6)
    const parts=surfaces.map(surface=>{
      const result=modifier.modify(surface)
      result.deleteAttribute('uv')
      surface.dispose()
      return result
    })
    this.geometry=mergeGeometries(parts,false)
    parts.forEach(p=>p.dispose())
    const vertices=this.geometry.attributes.position.array,count=vertices.length/3
    const bary=new Float32Array(count*3),uv=new Float32Array(count*2),seeds=new Float32Array(count)
    // Match the wire surface to nearby simulated particles once at creation.
    // Spatial buckets avoid a full mesh-vertices × particle-count search.
    const cell=.12,buckets=new Map(),cache=new Map(),positions=samples.positions
    const key=(x,y,z)=>`${x},${y},${z}`
    for(let i=0;i<positions.length/3;i++) {
      const k=key(Math.floor(positions[i*3]/cell),Math.floor(positions[i*3+1]/cell),Math.floor(positions[i*3+2]/cell))
      if(!buckets.has(k))buckets.set(k,[])
      buckets.get(k).push(i)
    }
    for(let v=0;v<count;v++) {
      const x=vertices[v*3],y=vertices[v*3+1],z=vertices[v*3+2]
      const k=`${x.toFixed(5)},${y.toFixed(5)},${z.toFixed(5)}`
      let nearest=cache.get(k)
      if(nearest===undefined) {
        const gx=Math.floor(x/cell),gy=Math.floor(y/cell),gz=Math.floor(z/cell)
        let distance=Infinity;nearest=0
        for(let dx=-2;dx<=2;dx++)for(let dy=-2;dy<=2;dy++)for(let dz=-2;dz<=2;dz++) {
          for(const i of buckets.get(key(gx+dx,gy+dy,gz+dz))||[]) {
            const d=(x-positions[i*3])**2+(y-positions[i*3+1])**2+(z-positions[i*3+2])**2
            if(d<distance){distance=d;nearest=i}
          }
        }
        cache.set(k,nearest)
      }
      bary[v*3+v%3]=1
      uv.set(samples.uvs.subarray(nearest*2,nearest*2+2),v*2)
      seeds[v]=samples.seeds[nearest]
    }
    this.geometry.setAttribute('aBary',new THREE.BufferAttribute(bary,3))
    this.geometry.setAttribute('aParticleUv',new THREE.BufferAttribute(uv,2))
    this.geometry.setAttribute('aSeed',new THREE.BufferAttribute(seeds,1))
    this.material=new THREE.ShaderMaterial({uniforms,vertexShader:vertex,fragmentShader:fragment,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.FrontSide})
    this.mesh=new THREE.Mesh(this.geometry,this.material);this.mesh.name='Instagram_Triangular_Lattice';this.mesh.frustumCulled=false;parent.add(this.mesh)
  }

  destroy(){this.mesh.removeFromParent();this.geometry.dispose();this.material.dispose()}
}
