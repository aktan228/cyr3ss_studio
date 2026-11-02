import * as THREE from 'three'

const vertexShader=/* glsl */`
varying vec2 vUv;
void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`
const fragmentShader=/* glsl */`
uniform float uTime,uBuild;
varying vec2 vUv;
void main(){
  if(vUv.x>uBuild || uBuild<.001)discard;
  float d=abs(fract(vUv.x-uTime*.1)-.5);
  float pulse=exp(-d*d*850.);
  gl_FragColor=vec4(vec3(.35,1.05,2.)*(.65+pulse*.65),uBuild*.75);
}`

// Two broken luminous outlines, aligned with the existing .9-scale mesh field.
export default class InstagramContainerRings {
  constructor(parent,shared) {
    this.shared=shared
    this.group=new THREE.Group();this.group.name='Instagram_Container_Rings';parent.add(this.group)
    this.geometry=new THREE.TorusGeometry(1.71,.0081,6,128,Math.PI*.86)
    this.levels=[]
    for(let level=0;level<2;level++) {
      const group=new THREE.Group()
      const material=new THREE.ShaderMaterial({
        transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
        uniforms:{uTime:shared.uTime,uBuild:{value:0}},vertexShader,fragmentShader,
      })
      for(let side=0;side<2;side++) {
        const arc=new THREE.Mesh(this.geometry,material)
        arc.rotation.set(Math.PI/2,0,side*Math.PI);group.add(arc)
      }
      this.levels.push({group,material});this.group.add(group)
    }
    this.update(0)
  }

  update(progress) {
    for(let i=0;i<2;i++) {
      const {group,material}=this.levels[i]
      const build=THREE.MathUtils.smoothstep(progress,i?.1:0,i?.55:.35)
      group.position.y=(i?1.746:-1.746)*THREE.MathUtils.smoothstep(progress,.05,.8)
      group.scale.setScalar(.12+.88*build)
      group.rotation.y=this.shared.uTime.value*.12+(i?1:-1)*(1-build)*.75
      group.visible=build>.001
      material.uniforms.uBuild.value=build
    }
  }

  destroy() {
    this.group.removeFromParent();this.geometry.dispose()
    this.levels.forEach(({material})=>material.dispose())
  }
}
