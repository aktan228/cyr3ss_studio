import * as THREE from 'three'

const gleamVertex=/* glsl */`
varying vec3 vNormal,vView,vPosition;
void main(){
  vPosition=position;vec4 mv=modelViewMatrix*vec4(position,1.);
  vNormal=normalize(normalMatrix*normal);vView=-mv.xyz;
  gl_Position=projectionMatrix*mv;
}`
const gleamFragment=/* glsl */`
uniform float uBuild,uTime,uMotion;
varying vec3 vNormal,vView,vPosition;
void main(){
  vec3 n=normalize(vNormal),v=normalize(vView);
  float rim=pow(1.-abs(dot(n,v)),4.);
  float stripe=pow(max(0.,dot(n,normalize(vec3(.8,.1,.6)))),60.);
  float fade=1.-smoothstep(1.55,1.86,abs(vPosition.y));
  float scan=exp(-pow((vPosition.y-(-1.8+uBuild*3.6))/.16,2.))*(1.-uBuild);
  float alpha=(rim*.025+stripe*.055+scan*.08)*fade*uBuild;
  gl_FragColor=vec4(.6,.8,1.,alpha);
}`

export default class InstagramCapsule {
  constructor(parent,shared) {
    this.group=new THREE.Group();this.group.name='Instagram_Glass_Capsule';parent.add(this.group)
    this.owned=[]
    const mesh=(geometry,material,name)=>{
      const object=new THREE.Mesh(geometry,material);object.name=name;this.group.add(object);this.owned.push(object);return object
    }
    const profile=[]
    const add=(r,y)=>profile.push(new THREE.Vector2(r,y))
    add(0,-2.05);add(1.65,-2.05)
    for(let i=1;i<=8;i++){const a=-Math.PI/2+i*Math.PI/16;add(1.65+.2*Math.cos(a),-1.85+.2*Math.sin(a))}
    add(1.85,1.85)
    for(let i=1;i<=8;i++){const a=i*Math.PI/16;add(1.65+.2*Math.cos(a),1.85+.2*Math.sin(a))}
    add(0,2.05);add(0,2.01);add(1.65,2.01)
    for(let i=1;i<=8;i++){const a=Math.PI/2-i*Math.PI/16;add(1.65+.16*Math.cos(a),1.85+.16*Math.sin(a))}
    add(1.81,-1.85)
    for(let i=1;i<=8;i++){const a=-i*Math.PI/16;add(1.65+.16*Math.cos(a),-1.85+.16*Math.sin(a))}
    add(0,-2.01);add(0,-2.05)
    this.glass=mesh(new THREE.LatheGeometry(profile,96),new THREE.MeshPhysicalMaterial({
      color:0xebf4ff,metalness:0,roughness:.1,transmission:.98,thickness:.04,ior:1.33,
      attenuationColor:0xb6d4ed,attenuationDistance:12,clearcoat:.5,clearcoatRoughness:.12,
      transparent:true,opacity:0,depthWrite:false,side:THREE.FrontSide,
    }),'Capsule_Clear_Rounded_Glass')
    const baseProfile=[[0,-2.29],[1.82,-2.29],[1.98,-2.24],[1.98,-2.13],[1.91,-2.055],[0,-2.055]].map(([r,y])=>new THREE.Vector2(r,y))
    this.base=mesh(new THREE.LatheGeometry(baseProfile,64),new THREE.MeshStandardMaterial({color:0x131c29,metalness:.72,roughness:.36,transparent:true,opacity:0}),'Capsule_Graphite_Base')
    this.uniforms={uTime:shared.uTime,uMotion:shared.uMotion,uBuild:{value:0}}
    this.gleam=mesh(new THREE.CylinderGeometry(1.853,1.853,3.7,96,1,true),new THREE.ShaderMaterial({
      uniforms:this.uniforms,vertexShader:gleamVertex,fragmentShader:gleamFragment,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.FrontSide,
    }),'Capsule_Soft_Reflections')
    this.indicator=mesh(new THREE.BoxGeometry(.065,.012,.025),new THREE.MeshBasicMaterial({color:0x4c9bcc,transparent:true,opacity:0}),'Capsule_Status_Light')
    this.indicator.position.set(0,-2.12,1.971)
    this.group.visible=false
  }

  update(progress) {
    const base=THREE.MathUtils.smoothstep(progress,0,.25),glass=THREE.MathUtils.smoothstep(progress,.1,.7)
    this.group.visible=base>.001
    this.base.material.opacity=base
    this.glass.material.opacity=glass
    this.glass.visible=glass>.001;this.gleam.visible=this.glass.visible
    this.uniforms.uBuild.value=glass
    this.indicator.material.opacity=glass*.6
  }

  destroy(){
    this.group.removeFromParent()
    for(const mesh of this.owned){mesh.geometry.dispose();mesh.material.dispose()}
  }
}
