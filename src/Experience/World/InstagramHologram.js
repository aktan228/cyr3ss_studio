import * as THREE from 'three'
import { GPUComputationRenderer } from 'three/addons/misc/GPUComputationRenderer.js'
import { MeshSurfaceSampler } from 'three/addons/math/MeshSurfaceSampler.js'
import { velocityShader, offsetShader, particleVertex, particleFragment } from './InstagramShaders.js'

import { logoContours } from './HomeSign.js'
import InstagramInstallation from './InstagramInstallation.js'

export const INSTAGRAM_ROTATION_SPEED=.48

// A quiet, fully formed icon between short fluid deformation episodes.
export function instagramFlowPulse(time) {
  const phase=((time%16)+16)%16
  return THREE.MathUtils.smoothstep(phase,5,7)*(1-THREE.MathUtils.smoothstep(phase,9,11))
}

// Same visual vocabulary as cortiz2894/hologram-particles, adapted to the
// existing Three r170 WebGL scene. No second renderer or animation loop.
export function instagramSurfaces() {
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
  const border=new THREE.ExtrudeGeometry(frame,{depth:.48,bevelEnabled:true,bevelSegments:3,steps:1,bevelSize:.035,bevelThickness:.035,curveSegments:24})
  border.translate(0,0,-.24)
  const lens=new THREE.TorusGeometry(.65,.115,12,80)
  lens.scale(1,1,2.2)
  const flash=new THREE.SphereGeometry(.14,16,10); flash.scale(1,1,1.8); flash.translate(.79,.79,0)
  return [border,lens,flash]
}

function c3Surfaces() {
  const contours=logoContours()
  // Fit both glyphs together so the smaller 3 keeps its original alignment.
  const bounds=new THREE.Box2().setFromPoints(contours.flat())
  const center=bounds.getCenter(new THREE.Vector2())
  const scale=2.68/bounds.getSize(new THREE.Vector2()).x
  return contours.map(points=>{
    const shape=new THREE.Shape(points.map(p=>p.sub(center).multiplyScalar(scale)))
    return new THREE.ExtrudeGeometry(shape,{
      depth:.48,bevelEnabled:true,bevelSegments:3,bevelSize:.025,bevelThickness:.035,
    }).translate(0,0,-.24)
  })
}

export function sampleInstagram(count) {
  return sampleSurface(count, instagramSurfaces())
}

export function sampleC3(count) {
  const glyphs = new Uint8Array(count)
  return { ...sampleSurface(count, c3Surfaces(), glyphs), glyphs }
}

function sampleSurface(count, geometries, glyphs) {
  let seed=1701
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  const samplers=geometries.map(g=>new MeshSurfaceSampler(new THREE.Mesh(g)).setRandomGenerator(random).build())
  const positions=new Float32Array(count*3), normals=new Float32Array(count*3), seeds=new Float32Array(count)
  const point=new THREE.Vector3(), normal=new THREE.Vector3()
  for(let i=0;i<count;i++) {
    const pick = random()
    const index = glyphs ? Number(pick >= .52) : pick < .67 ? 0 : pick < .965 ? 1 : 2
    if (glyphs) glyphs[i] = index
    samplers[index].sample(point,normal)
    point.toArray(positions,i*3); normal.toArray(normals,i*3); seeds[i]=random()
  }
  geometries.forEach(g=>g.dispose())
  return {positions,normals,seeds}
}

// Pair nearby angular sectors, then match the inner and outer contours
// within each sector. The same instance keeps its seed and brush velocity.
function surfaceOrder(points) {
  const count = points.length / 3
  const keys = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    const x = points[i*3], y = points[i*3+1]
    const sector = Math.floor(Math.atan2(y, x) * 16)
    keys[i] = sector * 4 + Math.hypot(x, y) + points[i*3+2] * .15
  }
  return Uint32Array.from(keys, (_, i) => i).sort((a,b) => keys[a] - keys[b])
}

function c3Targets(positions, side) {
  const count = side * side
  const target = sampleC3(count)
  const from = surfaceOrder(positions), to = surfaceOrder(target.positions)
  const rest = new Float32Array(count * 4), normals = new Float32Array(count * 4)
  for (let i = 0; i < count; i++) {
    const dest = from[i] * 4, src = to[i] * 3
    for (let axis = 0; axis < 3; axis++) {
      rest[dest + axis] = target.positions[src + axis]
      normals[dest + axis] = target.normals[src + axis]
    }
    rest[dest+3] = target.glyphs[to[i]]
  }
  const texture = data => {
    const map = new THREE.DataTexture(data, side, side, THREE.RGBAFormat, THREE.FloatType)
    map.needsUpdate = true
    return map
  }
  return { uC3: {value:texture(rest)}, uC3Normals: {value:texture(normals)}, uShape: {value:0} }
}

export default class InstagramHologram {
  constructor(experience) {
    this.experience=experience
    this.group=new THREE.Group(); this.group.name='Instagram_Hologram'; this.group.visible=false
    this.group.scale.setScalar(.72)
    this.baseQuaternion=new THREE.Quaternion()
    this.model=new THREE.Group(); this.group.add(this.model); experience.scene.add(this.group)
    this.preference=matchMedia('(prefers-reduced-motion: reduce)')
    this.assembly=0; this.morph=1; this.clock=0; this.reveal=0; this.drag=null; this.pointerInside=false
    this.prewarmHandle=null; this.prewarmViaIdle=false; this.physicsCooldown=0; this.physicsResetPending=false; this.destroyed=false
    this.pointer=new THREE.Vector2(); this.hit=new THREE.Vector3(); this.previous=new THREE.Vector3()
    this.pointerWorld=new THREE.Vector3(); this.worldScale=new THREE.Vector3()
    this.stir=0; this.cursorStir=0; this.hoverYaw=0; this.hoverPitch=0; this.targetHoverYaw=0; this.targetHoverPitch=0
    this.autoSpinSpeed=-0.28; this.autoSpinWeight=0
    this.logoYaw=0; this.targetLogoYaw=0; this.previousLogoYaw=0; this.yawVelocity=0
    this.raycaster=new THREE.Raycaster(); this.plane=new THREE.Plane()
    this.center=new THREE.Vector3(); this.axis=new THREE.Vector3(); this.inverse=new THREE.Quaternion()
    this.onMove=e=>{
      this.pointer.set(e.clientX/experience.sizes.width*2-1,1-e.clientY/experience.sizes.height*2)
      this.pointerInside=e.target===experience.canvas
      if(this.drag?.id===e.pointerId) {
        this.yawVelocity=0
        const dx=e.clientX-this.drag.x
        const deltaYaw=dx*.0085
        const now=performance.now()
        const moveDt=THREE.MathUtils.clamp((now-this.drag.t)/1000,.004,.08)
        this.targetLogoYaw+=deltaYaw
        this.drag.vel=THREE.MathUtils.lerp(this.drag.vel,THREE.MathUtils.clamp(deltaYaw/moveDt,-14,14),.32)
        this.drag.x=e.clientX
        this.drag.t=now
      }
    }
    this.onDown=e=>{
      if(!this.isInteractive() || e.button!==0) return
      this.yawVelocity=0
      this.targetLogoYaw=this.logoYaw
      this.onMove(e); this.drag={id:e.pointerId,x:e.clientX,t:performance.now(),vel:0}
    }
    this.onUp=e=>{
      if(this.drag?.id===e.pointerId) {
        this.yawVelocity=!this.preference.matches && (performance.now()-this.drag.t)<100
          ? THREE.MathUtils.clamp(this.drag.vel*.6,-8,8)
          : 0
        this.drag=null
      }
      if(e.pointerType==='touch')this.onLeave()
    }
    this.onLeave=()=>{this.pointerInside=false;this.pointerReady=false}
    this.onBlur=()=>{this.onLeave();this.drag=null;this.yawVelocity=0;this.targetHoverYaw=0;this.targetHoverPitch=0}
    this.shapeTarget = 0
    this.shapeControls = document.querySelector?.('.social-shapes')
    this.switchShape = event => {
      if (event.type === 'keydown' && !['ArrowLeft','ArrowRight'].includes(event.key)) return
      if (event.type === 'click') {
        const button = event.target.closest('button')
        if (!button) return
        if (button.hasAttribute('data-contact')) return document.getElementById('contact-open').click()
        if (button.hasAttribute('data-home')) return this.experience.navigation.select(0)
      }
      if (!this.isInteractive()) return
      event.preventDefault()
      this.shapeTarget = 1 - this.shapeTarget
      this.shapeControls.classList.toggle('show-c3', !!this.shapeTarget)
      this.shapeControls.querySelector('.social-preview').setAttribute('aria-label',
        this.shapeTarget ? 'Show Instagram hologram' : 'Show CYR3S hologram')
      if (event.target.closest('.social-current')) {
        this.shapeControls.querySelector(this.shapeTarget ? '[data-home]' : '#instagram-contact').focus()
      }
      this.shapeControls.querySelector('output').textContent = this.shapeTarget ? 'C3' : 'Instagram'
    }
    this.shapeControls?.addEventListener('click', this.switchShape)
    this.shapeControls?.addEventListener('keydown', this.switchShape)
    experience.canvas.addEventListener('pointerdown',this.onDown)
    window.addEventListener('pointermove',this.onMove,{passive:true})
    window.addEventListener('pointerup',this.onUp)
    window.addEventListener('pointercancel',this.onUp)
    experience.canvas.addEventListener('pointerleave',this.onLeave)
    window.addEventListener('blur',this.onBlur)
  }

  isInteractive() { const n=this.experience.navigation; return this.group.visible && this.assembly>=.999 && n?.progress>.999 && !n.transitioning && !n.portal?.active && !this.experience.contactPanel?.isOpen }

  setTarget(target,approach,up) {
    this.group.position.copy(target)
    this.baseQuaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(approach,new THREE.Vector3(),up))
    this.group.quaternion.copy(this.baseQuaternion)
  }

  schedulePrewarm() {
    if (this.initialized || this.prewarmHandle !== null || this.destroyed) return
    const run = () => {
      this.prewarmHandle = null
      if (!this.initialized && !this.destroyed) this.initialize()
    }
    if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
      this.prewarmViaIdle = true
      this.prewarmHandle = window.requestIdleCallback(run, { timeout: 600 })
    } else if (typeof setTimeout === 'function') {
      this.prewarmViaIdle = false
      this.prewarmHandle = setTimeout(run, 120)
    }
  }

  initialize() {
    const e=this.experience
    const coarse=typeof matchMedia==='function'&&Boolean(matchMedia('(pointer: coarse)')?.matches)
    const dpr=typeof window!=='undefined'?(window.devicePixelRatio||1):1
    const cores=typeof navigator!=='undefined'?(navigator.hardwareConcurrency||8):8
    const mobile=e.sizes.width<768||coarse
    const side=mobile?80:(e.sizes.width>=1280&&cores>6&&dpr<2?160:128)
    const size=side===160?.0135:side===128?.0155:.0235
    const count=side*side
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
    this.uniforms={uTime:{value:0},uReveal:{value:0},uMorph:{value:1},uMotion:{value:1},uStir:{value:0},uFlow:{value:0},uSize:{value:size},uOffset:{value:this.zeroTexture},uParticleVelocity:{value:this.zeroTexture},uPreviousTime:{value:0},uPreviousFlow:{value:0},uPreviousStir:{value:0},uFrameDt:{value:.016}}
    this.shapeUniforms = c3Targets(positions, side)
    Object.assign(this.uniforms, this.shapeUniforms)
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
      this.physics={uRest:{value:this.restTexture},uNormals:{value:this.normalTexture},uTime:this.uniforms.uTime,uStir:this.uniforms.uStir,uFlow:this.uniforms.uFlow,uDt:{value:0},uActive:{value:0},uReset:{value:1},uPointer:{value:new THREE.Vector3()},uPointerFrom:{value:new THREE.Vector3()},uVelocity:{value:new THREE.Vector3()},uAxis:{value:new THREE.Vector3(0,0,1)}}
      for(const variable of [this.offset,this.velocity]) {
        this.gpu.setVariableDependencies(variable,[this.offset,this.velocity])
        Object.assign(variable.material.uniforms,this.physics,this.shapeUniforms)
      }
      const error=this.gpu.init()
      if(error) {this.gpu.dispose();this.gpu=null}
    }
    this.installation=new InstagramInstallation(this.group,this.uniforms)
    this.initialized=true
  }

  prepareWarm() {
    if (!this.initialized) this.initialize()
    this._warmState = {
      visible: this.group.visible,
      particlesVisible: this.particles.visible,
      position: this.group.position.clone(),
      reveal: this.uniforms.uReveal.value,
      assembly: this.assembly,
    }
    this.group.position.set(0, 0, 0)
    this.group.visible = true
    this.particles.visible = true
    this.uniforms.uReveal.value = 1
    this.uniforms.uMorph.value = 1
    this.installation?.update(1, 0)
    if (this.gpu) {
      this.physics.uReset.value = 1
      this.physics.uActive.value = 0
      this.physics.uDt.value = 0.008
      this.gpu.compute()
      this.uniforms.uOffset.value = this.gpu.getCurrentRenderTarget(this.offset).texture
      this.uniforms.uParticleVelocity.value = this.gpu.getCurrentRenderTarget(this.velocity).texture
    }
  }

  finishWarm() {
    const s = this._warmState
    if (!s) return
    this.group.position.copy(s.position)
    this.group.visible = s.visible
    this.particles.visible = s.particlesVisible
    this.uniforms.uReveal.value = s.reveal
    this.installation?.update(s.assembly, 0)
    this.uniforms.uOffset.value = this.zeroTexture
    this.uniforms.uParticleVelocity.value = this.zeroTexture
    this.physicsResetPending = true
    this._warmState = null
  }

  update() {
    const e=this.experience,nav=e.navigation
    if(document.hidden){this.onBlur();return}
    if(e.ready && nav?.route && nav.progress>=.65 && !this.initialized) this.schedulePrewarm()
    const inPortal=Boolean(nav?.portal?.active && nav.portal.showInstagram)
    if(nav?.portal?.active && !nav.portal.showInstagram) { this.group.visible=false; this.onBlur(); return }
    const hiddenBeforeThird=!inPortal && nav.progress<=0.79
    const active=!hiddenBeforeThird && e.ready && nav?.route && (inPortal || nav.progress>.80 || this.assembly>.001 || this.reveal>.001)
    if (!active && this.inactive) return
    this.inactive = !active
    this.group.visible=!!active
    const interactive=!!active && this.isInteractive()
    if(!active) {this.assembly=0;this.morph=1;this.reveal=0;this.stir=0;this.cursorStir=0;this.hoverYaw=0;this.hoverPitch=0;this.targetHoverYaw=0;this.targetHoverPitch=0;this.autoSpinWeight=0;this.logoYaw=0;this.targetLogoYaw=0;this.previousLogoYaw=0;this.yawVelocity=0;this.physicsCooldown=0;this.physicsResetPending=true;this.onBlur();return}
    if(!this.initialized)this.initialize()
    const reduced=this.preference.matches,dt=Math.min(e.time.delta/1000,.032)
    const shape = this.shapeUniforms.uShape
    const step = Math.min(e.time.delta, 64) / 1150
    shape.value = reduced ? this.shapeTarget : THREE.MathUtils.clamp(this.shapeTarget, shape.value-step, shape.value+step)
    this.uniforms.uPreviousTime.value=this.uniforms.uTime.value
    this.uniforms.uPreviousFlow.value=this.uniforms.uFlow.value
    this.uniforms.uPreviousStir.value=this.uniforms.uStir.value
    this.uniforms.uFrameDt.value=dt
    if(!reduced)this.clock+=dt
    if(inPortal) {
      this.reveal=1
      this.assembly=1
    } else {
      const targetReveal=THREE.MathUtils.smoothstep(nav.progress,.805,.905)
      const targetAssembly=THREE.MathUtils.smoothstep(nav.progress,.815,.925)
      const buildDt=Math.min(e.time.delta/1000,.064)
      this.reveal=reduced?(nav.progress>.805?1:0)
        :THREE.MathUtils.clamp(targetReveal,this.reveal-buildDt/.44,this.reveal+buildDt/.44)
      this.assembly=reduced?(nav.progress>.805?1:0)
        :THREE.MathUtils.clamp(targetAssembly,this.assembly-buildDt/.48,this.assembly+buildDt/.48)
    }
    this.morph=1
    this.installation.update(this.assembly,this.clock)
    this.uniforms.uReveal.value=this.reveal
    this.uniforms.uMorph.value=1
    this.particles.visible=this.reveal>.001
    this.uniforms.uMotion.value=reduced?0:1
    this.uniforms.uTime.value=this.clock
    if(!inPortal) {
      const canAutoSpin=!reduced && interactive && !this.drag && Math.abs(this.yawVelocity)<0.08
      this.autoSpinWeight=THREE.MathUtils.lerp(this.autoSpinWeight,canAutoSpin?1:0,1-Math.exp(-dt*(canAutoSpin?1.4:6.0)))
      if(this.drag) {
        if((performance.now()-this.drag.t)>45) this.drag.vel*=Math.exp(-dt*14)
      } else if(!reduced) {
        if(Math.abs(this.yawVelocity)>.0005) {
          this.targetLogoYaw+=this.yawVelocity*dt
          this.yawVelocity*=Math.exp(-dt*2.8)
          if(Math.abs(this.yawVelocity)<=.0005) this.yawVelocity=0
        }
        if(this.autoSpinWeight>0.001) {
          this.targetLogoYaw+=this.autoSpinSpeed*this.autoSpinWeight*dt
        }
      }
      if(reduced) {
        this.logoYaw=this.targetLogoYaw
        this.yawVelocity=0
      } else {
        this.logoYaw=THREE.MathUtils.lerp(this.logoYaw,this.targetLogoYaw,1-Math.exp(-dt*(this.drag?6:4.2)))
      }
    } else {
      this.autoSpinWeight=0
      this.targetHoverYaw=0
      this.targetHoverPitch=0
    }
    const yawSpeed=Math.abs(this.logoYaw-this.previousLogoYaw)/Math.max(dt,.001)
    this.previousLogoYaw=this.logoYaw
    let nearIcon=false
    const needsBrush = this.pointerInside || this.pointerReady || this.physicsCooldown ||
      (reduced && this.physicsResetPending) || reduced !== this.wasReduced ||
      this.uniforms.uOffset.value !== this.zeroTexture
    if(this.gpu && needsBrush) {
      if(interactive && this.pointerInside && !reduced) {
        e.camera.instance.getWorldDirection(this.axis)
        this.model.getWorldPosition(this.center);this.plane.setFromNormalAndCoplanarPoint(this.axis,this.center)
        this.raycaster.setFromCamera(this.pointer,e.camera.instance)
        this.model.getWorldQuaternion(this.inverse).invert()
        this.physics.uAxis.value.copy(this.axis).applyQuaternion(this.inverse)
        const hit=this.raycaster.ray.intersectPlane(this.plane,this.hit)
        nearIcon=Boolean(hit && this.hit.distanceTo(this.center)<2.6)
        if(nearIcon) {
          this.physicsCooldown=4.5
          // Keep history in world coordinates: rotating the icon under a still
          // pointer must not manufacture a perpetual cursor velocity.
          if(!this.pointerReady){this.pointerWorld.copy(this.hit);this.previous.copy(this.hit);this.pointerReady=true}
          this.pointerWorld.lerp(this.hit,1-Math.exp(-dt*25))
          this.model.getWorldScale(this.worldScale)
          this.physics.uVelocity.value.subVectors(this.pointerWorld,this.previous)
            .applyQuaternion(this.inverse).divide(this.worldScale).divideScalar(Math.max(dt,.001)).clampLength(0,13)
          this.model.worldToLocal(this.physics.uPointerFrom.value.copy(this.previous))
          this.model.worldToLocal(this.physics.uPointer.value.copy(this.pointerWorld))
          this.previous.copy(this.pointerWorld)
          this.physics.uActive.value=1
          const localDist=this.physics.uPointer.value.length()
          const prox=THREE.MathUtils.clamp(1-(localDist-0.9)/2.6,0,1)
          const pSpeed=this.physics.uVelocity.value.length()
          this.cursorStir=Math.max(this.cursorStir,THREE.MathUtils.clamp((pSpeed/13)*prox*0.85,0,1))
          if(!this.drag) {
            this.targetHoverYaw=THREE.MathUtils.clamp(this.physics.uVelocity.value.x*0.0032*prox+this.pointer.x*0.032,-0.065,0.065)
            this.targetHoverPitch=THREE.MathUtils.clamp(-this.physics.uVelocity.value.y*0.0022*prox-this.pointer.y*0.024,-0.048,0.048)
          }
        } else {
          this.physics.uVelocity.value.multiplyScalar(Math.exp(-dt*11))
          this.pointerReady=false
          this.physics.uActive.value=0
        }
      } else {
        this.physics.uVelocity.value.multiplyScalar(Math.exp(-dt*11))
        this.pointerReady=false
        this.physics.uActive.value=0
      }
      if(reduced) {
        if(!this.wasReduced || this.physicsResetPending) {
          this.physics.uReset.value=1
          this.physics.uActive.value=0
          this.physics.uDt.value=dt/2
          this.gpu.compute();this.gpu.compute()
          this.physicsResetPending=false
        }
        this.physicsCooldown=0
        this.uniforms.uOffset.value=this.zeroTexture
        this.uniforms.uParticleVelocity.value=this.zeroTexture
      } else if(this.physicsCooldown>0) {
        if(!nearIcon) this.physicsCooldown=Math.max(0,this.physicsCooldown-dt)
        if(this.physicsCooldown===0) {
          this.physics.uReset.value=1
          this.physics.uActive.value=0
          this.physics.uDt.value=dt/2
          this.gpu.compute();this.gpu.compute()
          this.physicsResetPending=false
          this.uniforms.uOffset.value=this.zeroTexture
          this.uniforms.uParticleVelocity.value=this.zeroTexture
        } else {
          this.physics.uReset.value=this.physicsResetPending?1:0
          this.physicsResetPending=false
          this.physics.uDt.value=dt/2
          this.gpu.compute();this.gpu.compute()
          this.uniforms.uOffset.value=this.gpu.getCurrentRenderTarget(this.offset).texture
          this.uniforms.uParticleVelocity.value=this.gpu.getCurrentRenderTarget(this.velocity).texture
        }
      } else {
        this.uniforms.uOffset.value=this.zeroTexture
        this.uniforms.uParticleVelocity.value=this.zeroTexture
      }
    }
    if(!nearIcon || this.drag || inPortal || reduced) {
      this.targetHoverYaw*=Math.exp(-dt*4.6)
      this.targetHoverPitch*=Math.exp(-dt*4.6)
    }
    this.cursorStir*=Math.exp(-dt*3.4)
    this.hoverYaw=(reduced||inPortal)?0:THREE.MathUtils.lerp(this.hoverYaw,this.targetHoverYaw,1-Math.exp(-dt*6.0))
    this.hoverPitch=(reduced||inPortal)?0:THREE.MathUtils.lerp(this.hoverPitch,this.targetHoverPitch,1-Math.exp(-dt*6.0))
    const targetStir=Math.min(Math.max(yawSpeed*.3,this.cursorStir*.9),1)
    this.stir=reduced?0:THREE.MathUtils.lerp(this.stir,targetStir,1-Math.exp(-dt*5.5))
    this.uniforms.uStir.value=this.stir
    this.uniforms.uFlow.value=reduced?0:instagramFlowPulse(this.clock)
    // Keep the arrival front-facing. Auto-spin and drag turn the logo about the
    // installation's upright axis like a display turntable, exposing its sides without rolling.
    this.model.rotation.set(this.hoverPitch,this.logoYaw+this.hoverYaw,0)
    this.model.updateWorldMatrix(true,false)
    this.wasReduced=reduced
  }

  destroy() {
    this.shapeControls?.removeEventListener('click', this.switchShape)
    this.shapeControls?.removeEventListener('keydown', this.switchShape)
    this.shapeUniforms?.uC3.value.dispose()
    this.shapeUniforms?.uC3Normals.value.dispose()
    this.destroyed=true
    if(this.prewarmHandle!==null) {
      if(this.prewarmViaIdle && typeof window!=='undefined' && typeof window.cancelIdleCallback==='function') window.cancelIdleCallback(this.prewarmHandle)
      else if(typeof clearTimeout==='function') clearTimeout(this.prewarmHandle)
      this.prewarmHandle=null
    }
    const canvas=this.experience.canvas
    canvas.removeEventListener('pointerdown',this.onDown);canvas.removeEventListener('pointerleave',this.onLeave)
    window.removeEventListener('pointermove',this.onMove);window.removeEventListener('pointerup',this.onUp)
    window.removeEventListener('pointercancel',this.onUp);window.removeEventListener('blur',this.onBlur)
    this.group.removeFromParent()
    this.offset?.material.dispose();this.velocity?.material.dispose()
    this.gpu?.dispose();this.restTexture?.dispose();this.normalTexture?.dispose();this.zeroTexture?.dispose()
    this.geometry?.dispose();this.material?.dispose();this.installation?.destroy()
  }
}

