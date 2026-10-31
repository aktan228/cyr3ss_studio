import * as THREE from 'three'

const beamVertex=/* glsl */`
varying vec2 vUv;
varying vec3 vNormal,vView;
void main(){
  vUv=uv;vec4 mv=modelViewMatrix*vec4(position,1.);
  vNormal=normalize(normalMatrix*normal);vView=-mv.xyz;
  gl_Position=projectionMatrix*mv;
}`
const beamFragment=/* glsl */`
uniform float uTime,uMotion,uPower;
varying vec2 vUv;
varying vec3 vNormal,vView;
void main(){
  float softEdge=pow(abs(dot(normalize(vNormal),normalize(vView))),1.7);
  float heightFade=pow(1.-smoothstep(.03,1.,vUv.y),2.);
  float foot=smoothstep(0.,.06,vUv.y);
  float pulse=.9+.1*sin(uTime*.8*uMotion+vUv.y*5.);
  float alpha=softEdge*heightFade*foot*pulse*uPower*.055;
  gl_FragColor=vec4(.12,.42,1.,alpha);
}`
const emitterVertex=/* glsl */`
varying vec2 vUv;
void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`
const emitterFragment=/* glsl */`
uniform float uTime,uMotion,uPower;
varying vec2 vUv;
void main(){
  float r=length(vUv-.5)*2.;
  float glow=exp(-r*r*7.)*(1.-smoothstep(.65,1.,r));
  float pulse=.85+.15*sin(uTime*.8*uMotion);
  gl_FragColor=vec4(.18,.55,1.1,glow*pulse*uPower*.55);
}`

export default class InstagramProjector {
  constructor(parent,shared) {
    this.group=new THREE.Group();this.group.name='Instagram_Projector';parent.add(this.group)
    this.uniforms={uTime:shared.uTime,uMotion:shared.uMotion,uPower:{value:0}}
    this.owned=[]
    const metal=new THREE.MeshStandardMaterial({color:0x111a28,metalness:.72,roughness:.4,transparent:true,opacity:0})
    const trim=new THREE.MeshStandardMaterial({color:0x29384c,metalness:.8,roughness:.32,transparent:true,opacity:0})
    this.metals=[metal,trim]
    const mesh=(geometry,material,name)=>{
      const object=new THREE.Mesh(geometry,material);object.name=name;this.group.add(object);this.owned.push(object);return object
    }
    const profile=[[0,-.105],[1.36,-.105],[1.5,-.065],[1.53,.015],[1.46,.085],[0,.085]].map(([r,y])=>new THREE.Vector2(r,y))
    this.body=mesh(new THREE.LatheGeometry(profile,64),metal,'Projector_Beveled_Base')
    this.body.position.y=-2.13
    this.top=mesh(new THREE.CylinderGeometry(1.44,1.46,.025,64),trim,'Projector_Top_Plate')
    this.top.position.y=-2.035
    this.socket=mesh(new THREE.CylinderGeometry(.48,.52,.03,48),metal,'Projector_Recessed_Emitter')
    this.socket.position.y=-2.01
    const additive={transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}
    this.emitter=mesh(new THREE.PlaneGeometry(1.15,1.15),new THREE.ShaderMaterial({...additive,uniforms:this.uniforms,vertexShader:emitterVertex,fragmentShader:emitterFragment}),'Projector_Soft_Source')
    this.emitter.rotation.x=-Math.PI/2;this.emitter.position.y=-1.991
    this.beam=mesh(new THREE.CylinderGeometry(1.42,.4,2.3,48,12,true),new THREE.ShaderMaterial({...additive,side:THREE.DoubleSide,uniforms:this.uniforms,vertexShader:beamVertex,fragmentShader:beamFragment}),'Projector_Fading_Light')
    this.beam.position.y=-.84;this.beam.frustumCulled=false
    this.indicator=mesh(new THREE.BoxGeometry(.065,.012,.025),new THREE.MeshBasicMaterial({color:0x4b9bd8,transparent:true,opacity:0}),'Projector_Indicator')
    this.indicator.position.set(0,-2.016,1.25)
    this.group.visible=false
  }

  update(progress) {
    const body=THREE.MathUtils.smoothstep(progress,0,.3),power=THREE.MathUtils.smoothstep(progress,.18,.7)
    this.group.visible=body>.001
    this.group.position.y=THREE.MathUtils.lerp(-.12,0,body)
    this.metals.forEach(material=>{material.opacity=body})
    this.uniforms.uPower.value=power
    this.indicator.material.opacity=power*.65
    this.beam.visible=power>.001;this.emitter.visible=this.beam.visible
  }

  destroy() {
    this.group.removeFromParent()
    const materials=new Set()
    for(const mesh of this.owned){mesh.geometry.dispose();materials.add(mesh.material)}
    materials.forEach(material=>material.dispose())
  }
}
