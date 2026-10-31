import * as THREE from 'three'
import { GPUComputationRenderer } from 'three/addons/misc/GPUComputationRenderer.js'
import { MeshSurfaceSampler } from 'three/addons/math/MeshSurfaceSampler.js'
import { velocityShader, offsetShader, particleVertex, particleFragment, shellVertex, shellFragment } from './InstagramShaders.js'

// Same visual vocabulary as cortiz2894/hologram-particles, adapted to the
// existing Three r170 WebGL scene. No second renderer or animation loop.
export function sampleInstagram(count) {
  const rounded = (path, half, radius) => {
    path.moveTo(-half+radius,-half)
    path.lineTo(half-radius,-half); path.absarc(half-radius,-half+radius,radius,-Math.PI/2,0)
    path.lineTo(half,half-radius); path.absarc(half-radius,half-radius,radius,0,Math.PI/2)
    path.lineTo(-half+radius,half); path.absarc(-half+radius,half-radius,radius,Math.PI/2,Math.PI)
    path.lineTo(-half,-half+radius); path.absarc(-half+radius,-half+radius,radius,Math.PI,Math.PI*1.5)
    path.closePath(); return path
  }
  const frame=rounded(new THREE.Shape(),1.34,.5)
  frame.holes.push(rounded(new THREE.Path(),1.12,.32))
  const border=new THREE.ExtrudeGeometry(frame,{depth:.19,bevelEnabled:true,bevelSegments:3,steps:1,bevelSize:.035,bevelThickness:.035,curveSegments:24})
  border.translate(0,0,-.095)
  const lens=new THREE.TorusGeometry(.65,.115,12,80)
  const flash=new THREE.SphereGeometry(.14,16,10); flash.translate(.79,.79,0)
  const geometries=[border,lens,flash]
  let seed=1701
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  const samplers=geometries.map(g=>new MeshSurfaceSampler(new THREE.Mesh(g)).setRandomGenerator(random).build())
  const positions=new Float32Array(count*3), normals=new Float32Array(count*3), seeds=new Float32Array(count)
  const point=new THREE.Vector3(), normal=new THREE.Vector3()
  for(let i=0;i<count;i++) {
    const pick=random(); const index=pick<.67?0:pick<.965?1:2
    samplers[index].sample(point,normal)
    point.toArray(positions,i*3); normal.toArray(normals,i*3); seeds[i]=random()
  }
  geometries.forEach(g=>g.dispose())
  return {positions,normals,seeds}
}

export default class InstagramHologram {
  constructor(experience) {
    this.experience=experience
    this.group=new THREE.Group(); this.group.name='Instagram_Hologram'; this.group.visible=false
    this.group.scale.setScalar(.72)
    this.model=new THREE.Group(); this.group.add(this.model); experience.scene.add(this.group)
    this.contact=document.querySelector('#instagram-contact')
    this.preference=matchMedia('(prefers-reduced-motion: reduce)')
    this.clock=0; this.reveal=0; this.rotation=0; this.drag=null; this.pointerInside=false
    this.pointer=new THREE.Vector2(); this.hit=new THREE.Vector3(); this.previous=new THREE.Vector3()
    this.pointerWorld=new THREE.Vector3(); this.worldScale=new THREE.Vector3()
    this.previousRotation=0; this.stir=0
    this.raycaster=new THREE.Raycaster(); this.plane=new THREE.Plane()
    this.center=new THREE.Vector3(); this.axis=new THREE.Vector3(); this.inverse=new THREE.Quaternion()
    this.onMove=e=>{
      this.pointer.set(e.clientX/experience.sizes.width*2-1,1-e.clientY/experience.sizes.height*2)
      this.pointerInside=e.target===experience.canvas
      if(this.drag?.id===e.pointerId) {
        this.rotation+=(e.clientX-this.drag.x)*.008
        this.drag.x=e.clientX
      }
    }
    this.onDown=e=>{
      if(!this.isInteractive() || e.button!==0) return
      this.onMove(e); this.drag={id:e.pointerId,x:e.clientX}
    }
    this.onUp=e=>{this.drag=null;if(e.pointerType==='touch')this.onLeave()}
    this.onLeave=()=>{this.pointerInside=false;this.pointerReady=false;this.drag=null}
    experience.canvas.addEventListener('pointerdown',this.onDown)
    window.addEventListener('pointermove',this.onMove,{passive:true})
    window.addEventListener('pointerup',this.onUp)
    window.addEventListener('pointercancel',this.onUp)
    experience.canvas.addEventListener('pointerleave',this.onLeave)
    window.addEventListener('blur',this.onLeave)
  }

  isInteractive() { const n=this.experience.navigation; return this.group.visible && n?.progress>.999 && !n.transitioning }

  setTarget(target,approach,up) {
    this.group.position.copy(target)
    this.group.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(approach,new THREE.Vector3(),up))
  }

  initialize() {
    const e=this.experience, side=e.sizes.width<768?96:192, count=side*side
    this.count=count
    const {positions,normals,seeds}=sampleInstagram(count)
    const uvs=new Float32Array(count*2), rest=new Float32Array(count*4), surfaceNormals=new Float32Array(count*4)
    for(let i=0;i<count;i++) {
      uvs[i*2]=(i%side+.5)/side;uvs[i*2+1]=(Math.floor(i/side)+.5)/side
      rest.set(positions.subarray(i*3,i*3+3),i*4);rest[i*4+3]=seeds[i]
      surfaceNormals.set(normals.subarray(i*3,i*3+3),i*4)
    }
    this.restTexture=new THREE.DataTexture(rest,side,side,THREE.RGBAFormat,THREE.FloatType);this.restTexture.needsUpdate=true
    this.normalTexture=new THREE.DataTexture(surfaceNormals,side,side,THREE.RGBAFormat,THREE.FloatType);this.normalTexture.needsUpdate=true
    this.zeroTexture=new THREE.DataTexture(new Uint8Array(4),1,1);this.zeroTexture.needsUpdate=true
    this.uniforms={uTime:{value:0},uReveal:{value:0},uMotion:{value:1},uStir:{value:0},uSize:{value:side===192?.012:.021},uOffset:{value:this.zeroTexture}}
    const sphere=new THREE.IcosahedronGeometry(1,0)
    this.geometry=new THREE.InstancedBufferGeometry()
    this.geometry.index=sphere.index;this.geometry.attributes=sphere.attributes
    this.geometry.setAttribute('aRest',new THREE.InstancedBufferAttribute(positions,3))
    this.geometry.setAttribute('aNormal',new THREE.InstancedBufferAttribute(normals,3))
    this.geometry.setAttribute('aSeed',new THREE.InstancedBufferAttribute(seeds,1))
    this.geometry.setAttribute('aUv',new THREE.InstancedBufferAttribute(uvs,2))
    this.geometry.instanceCount=count
    this.material=new THREE.ShaderMaterial({uniforms:this.uniforms,vertexShader:particleVertex,fragmentShader:particleFragment})
    this.particles=new THREE.Mesh(this.geometry,this.material);this.particles.frustumCulled=false;this.model.add(this.particles)
    // Floating-point render targets are required only for the live pusher.
    // Unsupported devices still render the complete icon and its HTML link.
    if(e.renderer.instance.extensions.has('EXT_color_buffer_float')) {
      this.gpu=new GPUComputationRenderer(side,side,e.renderer.instance).setDataType(THREE.HalfFloatType)
      this.offset=this.gpu.addVariable('textureOffset',offsetShader,this.gpu.createTexture())
      this.velocity=this.gpu.addVariable('textureVelocity',velocityShader,this.gpu.createTexture())
      this.physics={uRest:{value:this.restTexture},uNormals:{value:this.normalTexture},uTime:this.uniforms.uTime,uStir:this.uniforms.uStir,uDt:{value:0},uActive:{value:0},uReset:{value:1},uPointer:{value:new THREE.Vector3()},uPointerFrom:{value:new THREE.Vector3()},uVelocity:{value:new THREE.Vector3()},uAxis:{value:new THREE.Vector3(0,0,1)}}
      for(const variable of [this.offset,this.velocity]) {
        this.gpu.setVariableDependencies(variable,[this.offset,this.velocity])
        Object.assign(variable.material.uniforms,this.physics)
      }
      const error=this.gpu.init()
      if(error) {this.gpu.dispose();this.gpu=null}
    }
    this.shell=new THREE.Mesh(new THREE.CylinderGeometry(1.9,1.9,3.9,64,1,true),new THREE.ShaderMaterial({
      uniforms:this.uniforms,vertexShader:shellVertex,fragmentShader:shellFragment,transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,
    }))
    this.group.add(this.shell)
    this.rings=new THREE.Group();this.group.add(this.rings)
    this.ringMaterial=new THREE.MeshBasicMaterial({color:new THREE.Color(1,2.4,4),transparent:true,opacity:0,toneMapped:false})
    this.ringGeometry=new THREE.TorusGeometry(1.9,.009,6,100,Math.PI*.86)
    for(const y of [-1.94,1.94]) for(const angle of [0,Math.PI]) {
      const pivot=new THREE.Group(),ring=new THREE.Mesh(this.ringGeometry,this.ringMaterial)
      ring.rotation.x=Math.PI/2;pivot.rotation.y=angle;pivot.position.y=y;pivot.add(ring);this.rings.add(pivot)
    }
    const grid=[]
    for(let x=-18;x<=18;x++) for(let z=-18;z<=18;z++) if(x*x+z*z<324) grid.push(x*.15,-2.03,z*.15)
    this.grid=new THREE.Points(new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(grid,3)),new THREE.PointsMaterial({color:0x428bd2,size:.012,transparent:true,opacity:0,depthWrite:false}))
    this.group.add(this.grid)
    this.initialized=true
  }

  update() {
    const e=this.experience,nav=e.navigation
    if(document.hidden){this.onLeave();return}
    const active=e.ready && nav?.route && nav.progress>.92
    this.group.visible=!!active
    const interactive=!!active && this.isInteractive()
    this.contact.hidden=!interactive
    if(!active) {this.reveal=0;this.rotation=0;this.previousRotation=0;this.stir=0;this.onLeave();return}
    if(!this.initialized)this.initialize()
    const reduced=this.preference.matches,dt=Math.min(e.time.delta/1000,.032)
    if(!reduced)this.clock+=dt
    this.reveal=reduced?1:Math.min(1,this.reveal+dt/1.25)
    this.uniforms.uReveal.value=this.reveal*THREE.MathUtils.smoothstep(nav.progress,.92,.985)
    this.uniforms.uMotion.value=reduced?0:1
    this.uniforms.uTime.value=this.clock
    if(!reduced && !this.drag)this.rotation+=dt*.32
    const spin=Math.abs(this.rotation-this.previousRotation)/Math.max(dt,.001)
    this.previousRotation=this.rotation
    this.stir=reduced?0:THREE.MathUtils.lerp(this.stir,Math.min(spin*.35,1),1-Math.exp(-dt*5))
    this.uniforms.uStir.value=this.stir
    this.model.rotation.set(.06+(reduced?0:Math.sin(this.clock*.63)*.065),this.rotation-.16,reduced?0:Math.sin(this.clock*.41)*.025)
    this.rings.rotation.y=this.clock*.12
    this.ringMaterial.opacity=this.uniforms.uReveal.value*.7
    this.grid.material.opacity=this.uniforms.uReveal.value*.22
    this.model.updateWorldMatrix(true,false)
    if(this.gpu && (!reduced || !this.wasReduced)) {
      this.physics.uReset.value=this.reveal<dt/1.25+.001 || reduced?1:0
      this.physics.uActive.value=0
      e.camera.instance.getWorldDirection(this.axis)
      this.model.getWorldPosition(this.center);this.plane.setFromNormalAndCoplanarPoint(this.axis,this.center)
      this.raycaster.setFromCamera(this.pointer,e.camera.instance)
      this.model.getWorldQuaternion(this.inverse).invert()
      this.physics.uAxis.value.copy(this.axis).applyQuaternion(this.inverse)
      if(interactive && this.pointerInside && !reduced && this.raycaster.ray.intersectPlane(this.plane,this.hit)) {
        // Keep history in world coordinates: rotating the icon under a still
        // pointer must not manufacture a perpetual cursor velocity.
        if(!this.pointerReady){this.pointerWorld.copy(this.hit);this.previous.copy(this.hit);this.pointerReady=true}
        this.pointerWorld.lerp(this.hit,1-Math.exp(-dt*22))
        this.model.getWorldScale(this.worldScale)
        this.physics.uVelocity.value.subVectors(this.pointerWorld,this.previous)
          .applyQuaternion(this.inverse).divide(this.worldScale).divideScalar(Math.max(dt,.001)).clampLength(0,8)
        this.model.worldToLocal(this.physics.uPointerFrom.value.copy(this.previous))
        this.model.worldToLocal(this.physics.uPointer.value.copy(this.pointerWorld))
        this.previous.copy(this.pointerWorld)
        this.physics.uActive.value=1
      } else {this.physics.uVelocity.value.set(0,0,0);this.pointerReady=false}
      this.physics.uDt.value=dt/2
      this.gpu.compute();this.gpu.compute()
      this.uniforms.uOffset.value=this.gpu.getCurrentRenderTarget(this.offset).texture
    }
    this.wasReduced=reduced
  }

  destroy() {
    const canvas=this.experience.canvas
    canvas.removeEventListener('pointerdown',this.onDown);canvas.removeEventListener('pointerleave',this.onLeave)
    window.removeEventListener('pointermove',this.onMove);window.removeEventListener('pointerup',this.onUp)
    window.removeEventListener('pointercancel',this.onUp);window.removeEventListener('blur',this.onLeave)
    this.group.removeFromParent();this.contact.hidden=true
    this.offset?.material.dispose();this.velocity?.material.dispose()
    this.gpu?.dispose();this.restTexture?.dispose();this.normalTexture?.dispose();this.zeroTexture?.dispose()
    this.geometry?.dispose();this.material?.dispose();this.shell?.geometry.dispose();this.shell?.material.dispose()
    this.ringGeometry?.dispose();this.ringMaterial?.dispose();this.grid?.geometry.dispose();this.grid?.material.dispose()
  }
}
