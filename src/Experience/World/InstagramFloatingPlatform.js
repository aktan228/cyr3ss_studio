import * as THREE from 'three'

export const PLATFORM_STONE_TEXTURE='/textures/platform/grey-stone-v1.png'

export function platformOuterScale(fov,aspect) {
  const tangent=Math.tan(THREE.MathUtils.degToRad(fov/2))
  const arrival=Math.max(4.4,1.5/(tangent*Math.min(1,aspect)*.68))
  return THREE.MathUtils.clamp(arrival/.72*tangent*aspect*1.1/3.35,1.6,3.3)
}

export default class InstagramFloatingPlatform {
  constructor(parent,shared,{loadTexture}={}) {
    this.shared=shared;this.group=new THREE.Group();this.group.name='Instagram_Floating_Platform';parent.add(this.group)
    this.owned=[]
    const deck=new THREE.MeshStandardMaterial({color:0xe0e2e5,roughness:.88,metalness:.02,transparent:true,opacity:0})
    this.textures=[]
    const loader=loadTexture||(typeof document!=='undefined' && document.createElementNS?url=>new THREE.TextureLoader().load(url):null)
    if(loader){
      const texture=loader(PLATFORM_STONE_TEXTURE)
      texture.colorSpace=THREE.SRGBColorSpace
      texture.wrapS=texture.wrapT=THREE.MirroredRepeatWrapping
      texture.anisotropy=8
      texture.minFilter=THREE.LinearMipmapLinearFilter;texture.magFilter=THREE.LinearFilter
      texture.generateMipmaps=true
      this.textures.push(texture)
      deck.map=texture;deck.bumpMap=texture;deck.bumpScale=.0012
    }
    // Static object-space detail, filtered by pixel footprint. No animated
    // roughness or high-frequency derivative bump on the deck.
    deck.onBeforeCompile=shader=>{
      shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vDeck;')
      shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvDeck=position;')
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vDeck;')
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',THREE.ShaderChunk.map_fragment.replace(
        'diffuseColor *= sampledDiffuseColor;',
        'sampledDiffuseColor.rgb=mix(vec3(.42),sampledDiffuseColor.rgb,.18);\n diffuseColor *= sampledDiffuseColor;'
      ))
      shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        float footprint=max(length(dFdx(vDeck)),length(dFdy(vDeck)));
        float grain=sin(vDeck.x*21.+sin(vDeck.z*13.))*sin(vDeck.z*19.);
        diffuseColor.rgb*=.99+grain*.003*(1.-smoothstep(.025,.08,footprint));
      `)
      shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        #ifdef USE_MAP
          roughnessFactor=.9+clamp(sampledDiffuseColor.g,0.,1.)*.04;
        #else
          roughnessFactor=.88;
        #endif
      `)
    }
    deck.customProgramCacheKey=()=> 'floating-platform-subtle-stone-v5'
    const dark=new THREE.MeshStandardMaterial({color:0x9299a3,roughness:.9,metalness:.02,emissive:0x1b3040,emissiveIntensity:.25,transparent:true,opacity:0})
    const light=new THREE.MeshBasicMaterial({color:new THREE.Color(1.05,1.3,1.55),transparent:true,opacity:0,toneMapped:false,depthWrite:false,side:THREE.DoubleSide})
    this.materials=[deck,dark,light];this.light=light
    const add=(geometry,material,name)=>{
      const mesh=new THREE.Mesh(geometry,material);mesh.name=name;this.group.add(mesh);this.owned.push(mesh);return mesh
    }
    const lathe=profile=>{
      const geometry=new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),128)
      const p=geometry.attributes.position,n=geometry.attributes.normal,uv=geometry.attributes.uv
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
        if(Math.abs(n.getY(i))>.55)uv.setXY(i,x*.18,z*.18)
        else uv.setXY(i,uv.getX(i)*Math.PI*2*Math.hypot(x,z)*.18,y*.18)
      }
      return geometry
    }
    // Wide disc with a real recessed circular channel and bevelled perimeter.
    this.deck=add(lathe([[0,-.18],[3.18,-.18],[3.35,-.09],[3.35,.08],[3.25,.15],[3.02,.15],[2.99,.11],[2.99,.04],[2.71,.04],[2.71,.13],[0,.13]]),deck,'Floating_Platform_Outer_Deck')
    this.center=add(lathe([[0,.13],[1.51,.13],[1.62,.18],[1.62,.29],[1.55,.35],[0,.35]]),deck,'Floating_Platform_Central_Dais')
    this.channel=add(new THREE.RingGeometry(2.715,2.985,128),dark,'Floating_Platform_Recess')
    this.channel.rotation.x=-Math.PI/2;this.channel.position.y=.041
    this.glow=add(new THREE.CylinderGeometry(2.987,2.987,.095,128,1,true),light,'Floating_Platform_Soft_Channel_Light')
    this.glow.position.y=.077
    const seam=add(new THREE.RingGeometry(2.15,2.16,128),dark,'Floating_Platform_Inset_Seam')
    seam.rotation.x=-Math.PI/2;seam.position.y=.131
    this.washUniforms={uPower:{value:0}}
    const washMaterial=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,uniforms:this.washUniforms,
      vertexShader:'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:'uniform float uPower;varying vec3 vP;void main(){float r=length(vP.xy);float a=exp(-pow((r-2.98)/.13,2.))*uPower*.13;gl_FragColor=vec4(.65,.85,1.,a);}'})
    this.materials.push(washMaterial)
    this.wash=add(new THREE.RingGeometry(2.68,3.15,128),washMaterial,'Floating_Platform_Frosted_Channel_Wash')
    this.wash.rotation.x=-Math.PI/2;this.wash.position.y=.152
    this.outerMeshes=[this.deck,this.channel,this.glow,seam,this.wash]
    this.fitToView({fov:45,aspect:16/9})
    this.group.position.y=-1.9;this.group.visible=false
  }

  fitToView(camera) {
    const scale=platformOuterScale(camera.fov,camera.aspect)
    this.outerMeshes.forEach(mesh=>{
      if(mesh.geometry.type==='RingGeometry')mesh.scale.set(scale,scale,1)
      else mesh.scale.set(scale,1,scale)
    })
  }

  update(progress) {
    const build=THREE.MathUtils.smoothstep(progress,0,.35)
    const t=this.shared.uTime.value,motion=this.shared.uMotion.value
    this.group.visible=build>.001
    this.group.position.y=-1.9-(1-build)*.15+Math.sin(t*.55)*.035*motion
    this.group.rotation.set(Math.sin(t*.31)*.003*motion,0,Math.cos(t*.27)*.003*motion)
    this.materials[0].opacity=build;this.materials[1].opacity=build
    const power=THREE.MathUtils.smoothstep(progress,.15,.55)
    this.light.opacity=power*(.65+.025*Math.sin(t*.7)*motion)
    this.washUniforms.uPower.value=power
  }

  destroy(){
    this.group.removeFromParent()
    this.owned.forEach(mesh=>mesh.geometry.dispose())
    this.materials.forEach(material=>material.dispose())
    this.textures.forEach(texture=>texture.dispose())
  }
}
