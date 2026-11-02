import * as THREE from 'three'
import {noise} from './InstagramShaders.js'

// A local energy envelope; the same particles inside morph into the final icon.
export default class EnergyOrb {
  constructor(parent,shared) {
    this.group=new THREE.Group();this.group.name='Instagram_Ball_Lightning';parent.add(this.group)
    this.uniforms={uTime:shared.uTime,uMotion:shared.uMotion,uEnergy:{value:0}}
    this.geometry=new THREE.SphereGeometry(1.02,48,32)
    this.material=new THREE.ShaderMaterial({
      uniforms:this.uniforms,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
      vertexShader:`varying vec3 vPoint,vNormal,vView;
        void main(){vPoint=position;vec4 eye=modelViewMatrix*vec4(position,1.);
        vNormal=normalize(normalMatrix*normal);vView=-eye.xyz;gl_Position=projectionMatrix*eye;}`,
      fragmentShader:noise+`uniform float uTime,uMotion,uEnergy;
        varying vec3 vPoint,vNormal,vView;
        void main(){float t=uTime*uMotion;
          float n=noise3(vPoint*4.+vec3(t*.6,-t*.8,t*.3));
          float branches=1.-smoothstep(.015,.065,abs(sin(vPoint.y*14.+n*5.+t*2.)));
          float crossArc=1.-smoothstep(.02,.08,abs(sin(vPoint.x*11.-vPoint.z*7.+n*4.-t*1.7)));
          float rim=pow(1.-abs(dot(normalize(vNormal),normalize(vView))),2.8);
          float pulse=.8+.2*sin(t*7.+n*3.);
          float strength=(branches*.6+crossArc*.4+rim*.65)*pulse;
          gl_FragColor=vec4(vec3(.15,.58,1.35)*(1.+strength),strength*uEnergy*.65);
        }`,
    })
    this.shell=new THREE.Mesh(this.geometry,this.material);this.group.add(this.shell)
    const size=64,data=new Uint8Array(size*size*4)
    for(let y=0;y<size;y++)for(let x=0;x<size;x++) {
      const r=Math.hypot((x+.5)/size*2-1,(y+.5)/size*2-1)
      const i=(y*size+x)*4
      data.set([70,160,255,Math.round(Math.exp(-r*r*5.5)*Math.max(0,1-r)*150)],i)
    }
    this.texture=new THREE.DataTexture(data,size,size,THREE.RGBAFormat);this.texture.needsUpdate=true
    this.glowMaterial=new THREE.SpriteMaterial({map:this.texture,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending})
    this.glow=new THREE.Sprite(this.glowMaterial);this.glow.scale.set(4.5,4.5,1);this.group.add(this.glow)
  }
  update(presence,morph,reduced) {
    const energy=presence*(1-THREE.MathUtils.smoothstep(morph,.12,.85))
    this.uniforms.uEnergy.value=energy
    this.group.visible=energy>.001
    this.glowMaterial.opacity=energy*.85
    const t=reduced?0:this.uniforms.uTime.value
    this.shell.scale.setScalar(1+Math.sin(t*5)*.035)
    this.shell.rotation.set(t*.13,t*.21,t*.08)
  }
  destroy(){this.group.removeFromParent();this.geometry.dispose();this.material.dispose();this.texture.dispose();this.glowMaterial.dispose()}
}
