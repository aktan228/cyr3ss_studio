import * as THREE from 'three'
import { touchAxis } from '../JourneyInput.js'
import { GPUComputationRenderer } from 'three/addons/misc/GPUComputationRenderer.js'
import { sampleInstagram, brushLinks } from './InstagramParticles.js'
import { velocityShader, offsetShader, particleVertex, particleFragment } from './InstagramShaders.js'
import InstagramInstallation from './InstagramInstallation.js'

export { sampleInstagram }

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

const { smoothstep, clamp } = THREE.MathUtils

export default class InstagramHologram {
  constructor(experience) {
    this.experience = experience
    this.group = new THREE.Group()
    this.group.name = 'Instagram_Hologram'
    this.group.visible = false
    this.group.scale.setScalar(.72)
    this.baseQuaternion = new THREE.Quaternion()
    this.model = new THREE.Group()
    this.group.add(this.model)
    experience.scene.add(this.group)
    this.preference = matchMedia('(prefers-reduced-motion: reduce)')
    this.assembly = this.morph = this.clock = this.reveal = 0
    this.drag = this.prewarmHandle = null
    this.prewarmViaIdle = this.destroyed = false
    this.physicsCooldown = 0
    this.physicsResetPending = true
    this.pointerReady = this.pointerInside = this.pointerSampled = false
    this.stir = this.logoYaw = this.targetLogoYaw = this.yawVelocity = 0
    this.pointer = new THREE.Vector2()
    this.previousPointer = new THREE.Vector2()
    this.hit = new THREE.Vector3()
    this.previous = new THREE.Vector3()
    this.worldScale = new THREE.Vector3()
    this.raycaster = new THREE.Raycaster()
    this.plane = new THREE.Plane()
    this.center = new THREE.Vector3()
    this.axis = new THREE.Vector3()
    this.inverse = new THREE.Quaternion()

    this.onMove = e => {
      if (e.isPrimary === false || (this.drag && this.drag.id !== e.pointerId)) return
      const { width, height } = experience.sizes
      this.pointer.set(e.clientX / width * 2 - 1, 1 - e.clientY / height * 2)
      this.pointerInside = e.target === experience.canvas && e.pointerType !== 'touch'
      const drag = this.drag
      if (!drag) return
      if (!drag.horizontal) {
        const dx = Math.abs(e.clientX - drag.x), dy = Math.abs(e.clientY - drag.y)
        const axis = e.pointerType === 'touch' ? touchAxis(dx, dy)
          : Math.max(dx, dy) < 5 ? null : dy > dx ? 'vertical' : 'horizontal'
        if (!axis) return
        if (axis === 'vertical') {
          this.drag = null
          return
        }
        drag.horizontal = true
        experience.canvas.classList?.add('is-turning')
      }
      const now = performance.now()
      const dt = clamp((now - drag.t) / 1000, .004, .08)
      const turn = (e.clientX - drag.x) * Math.PI / clamp(Math.min(width, height) * .49, 185, 480)
      this.targetLogoYaw += turn
      const speed = clamp(turn / dt, -8, 8)
      drag.velocity = THREE.MathUtils.damp(drag.velocity, speed, 24, dt)
      drag.x = e.clientX
      drag.t = now
    }
    this.onDown = e => {
      if (!this.isInteractive() || e.button !== 0 || e.isPrimary === false || this.drag) return
      this.yawVelocity = 0
      this.targetLogoYaw = this.logoYaw
      this.onMove(e)
      this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), velocity: 0, horizontal: false }
    }
    this.onUp = e => {
      if (this.drag?.id !== e.pointerId) return
      experience.canvas.classList?.remove('is-turning')
      const released = e.type !== 'pointercancel' && !this.preference.matches
      const age = (performance.now() - this.drag.t) / 1000
      this.yawVelocity = released ? this.drag.velocity * .48 * Math.exp(-19 * age) : 0
      this.drag = null
      if (e.pointerType === 'touch' || !released) this.onLeave()
    }
    this.onLeave = () => {
      this.pointerInside = this.pointerReady = this.pointerSampled = false
    }
    this.onBlur = () => {
      experience.canvas.classList?.remove('is-turning')
      this.onLeave()
      this.drag = null
      this.yawVelocity = 0
    }
    experience.canvas.addEventListener('pointerdown', this.onDown)
    window.addEventListener('pointermove', this.onMove, { passive: true })
    window.addEventListener('pointerup', this.onUp)
    window.addEventListener('pointercancel', this.onUp)
    experience.canvas.addEventListener('pointerleave', this.onLeave)
    window.addEventListener('blur', this.onBlur)
  }

  isInteractive() {
    const { navigation, contactPanel, explorePanel } = this.experience
    return this.group.visible && this.morph === 1 && navigation?.progress > .999 &&
      !navigation.transitioning && !contactPanel?.isOpen && !explorePanel?.isOpen
  }

  rotateByKey(direction) {
    if (!this.isInteractive() || this.drag) return false
    this.yawVelocity = 0
    this.targetLogoYaw += direction * Math.PI / 12
    return true
  }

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
    if (this.initialized || this.destroyed) return
    const { sizes, renderer } = this.experience
    const touch = matchMedia('(pointer: coarse)').matches
    const cores = typeof navigator === 'undefined' ? 8 : navigator.hardwareConcurrency || 8
    const side = (touch && sizes.width < 1024) || sizes.width < 600 ? 128 : cores <= 4 ? 160 : 192
    this.count = side * side
    const samples = sampleInstagram(this.count)
    const uv = new Float32Array(this.count * 2)
    for (let i = 0; i < this.count; i++) {
      uv[i * 2] = (i % side + .5) / side
      uv[i * 2 + 1] = (Math.floor(i / side) + .5) / side
    }
    this.zeroTexture = new THREE.DataTexture(new Uint8Array(4), 1, 1)
    this.zeroTexture.needsUpdate = true
    this.uniforms = {
      uTime: { value: 0 }, uMotion: { value: 1 }, uStir: { value: 0 }, uFlow: { value: 0 },
      uFineMotion: { value: 1 }, uTurnLight: { value: 0 },
      uReveal: { value: 0 }, uGather: { value: 0 }, uMorph: { value: 0 },
      uSize: { value: .0355 * 192 / side }, uProjection: { value: 1 },
      uOffset: { value: this.zeroTexture }, uParticleVelocity: { value: this.zeroTexture },
    }
    this.geometry = new THREE.BufferGeometry()
    this.geometry.setAttribute('position', new THREE.BufferAttribute(samples.positions, 3))
    this.geometry.setAttribute('normal', new THREE.BufferAttribute(samples.normals, 3))
    this.geometry.setAttribute('aSeed', new THREE.BufferAttribute(samples.seeds, 1))
    this.geometry.setAttribute('aOrbit', new THREE.BufferAttribute(samples.orbits, 3))
    this.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    this.material = new THREE.ShaderMaterial({
      uniforms: this.uniforms, vertexShader: particleVertex, fragmentShader: particleFragment,
      transparent: true, depthWrite: true,
    })
    this.particles = new THREE.Points(this.geometry, this.material)
    this.particles.name = 'Instagram_Orbital_Particles'
    this.particles.frustumCulled = false
    this.model.add(this.particles)
    // Float targets are only needed for the live brush. The entire arrival and
    // turntable interaction still work without them.
    const hover = !touch || matchMedia('(any-hover: hover)').matches
    if (hover && renderer.instance.extensions.has('EXT_color_buffer_float')) this.initBrush(side, samples)
    this.installation = new InstagramInstallation(this.group, this.uniforms)
    this.initialized = true
  }

  initBrush(side, { positions, seeds }) {
    const rest = new Float32Array(this.count * 4)
    for (let i = 0; i < this.count; i++) {
      rest[i * 4] = positions[i * 3]
      rest[i * 4 + 1] = positions[i * 3 + 1]
      rest[i * 4 + 2] = positions[i * 3 + 2]
      rest[i * 4 + 3] = seeds[i]
    }
    this.restTexture = new THREE.DataTexture(rest, side, side, THREE.RGBAFormat, THREE.FloatType)
    this.restTexture.needsUpdate = true
    this.linkTexture = new THREE.DataTexture(brushLinks(positions, side), side, side)
    this.linkTexture.needsUpdate = true
    this.gpu = new GPUComputationRenderer(side, side, this.experience.renderer.instance).setDataType(THREE.HalfFloatType)
    this.offset = this.gpu.addVariable('textureOffset', offsetShader, this.gpu.createTexture())
    this.velocity = this.gpu.addVariable('textureVelocity', velocityShader, this.gpu.createTexture())
    this.physics = {
      uLinks: { value: this.linkTexture }, uRest: { value: this.restTexture }, uDt: { value: 0 }, uActive: { value: 0 }, uReset: { value: 1 },
      uPointer: { value: new THREE.Vector3() }, uPointerFrom: { value: new THREE.Vector3() },
      uVelocity: { value: new THREE.Vector3() }, uAxis: { value: new THREE.Vector3(0, 0, 1) },
    }
    for (const variable of [this.offset, this.velocity]) {
      this.gpu.setVariableDependencies(variable, [this.offset, this.velocity])
      Object.assign(variable.material.uniforms, this.physics)
    }
    if (this.gpu.init()) {
      this.gpu.dispose()
      this.gpu = null
    }
  }

  prepareWarm() {
    if (!this.initialized) this.initialize()
    this._warmState = {
      visible: this.group.visible,
      particlesVisible: this.particles.visible,
      position: this.group.position.clone(),
      reveal: this.uniforms.uReveal.value,
      assembly: this.assembly,
      morph: this.morph,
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
    this.uniforms.uMorph.value = s.morph
    this.installation?.update(s.assembly, 0)
    this.uniforms.uOffset.value = this.zeroTexture
    this.uniforms.uParticleVelocity.value = this.zeroTexture
    this.physicsResetPending = true
    this._warmState = null
  }

  update() {
    if (this.destroyed) return
    const { ready, navigation, time, sizes, renderer } = this.experience
    if (document.hidden) {
      this.onBlur()
      return
    }
    const progress = ready && navigation?.route ? navigation.progress : 0
    const reduced = this.preference.matches
    if (progress >= .65 && !this.initialized) this.schedulePrewarm()
    if (progress <= (reduced ? .90 : .802)) {
      if (!this.group.visible) return
      this.group.visible = false
      this.assembly = this.morph = this.reveal = this.stir = this.clock = this.settledTime = 0
      this.targetLogoYaw = this.logoYaw = this.physicsCooldown = 0
      this.model.rotation.y = 0
      this.group.scale.setScalar(.72)
      this.installation.update(0)
      this.uniforms.uReveal.value = this.uniforms.uGather.value = this.uniforms.uMorph.value = 0
      this.uniforms.uOffset.value = this.uniforms.uParticleVelocity.value = this.zeroTexture
      this.physicsResetPending = true
      this.onBlur()
      return
    }
    if (!this.initialized) this.initialize()
    this.group.visible = true
    const dt = clamp(time.delta / 1000, 0, .064)
    if (!reduced) this.clock += dt

    // The progression is a pure function of camera travel. Scrubbing back
    // reverses every stage, including a partially folded lens, without a timer.
    this.reveal = reduced ? 1 : smoothstep(progress, .802, .842)
    this.assembly = reduced ? 1 : smoothstep(progress, .815, .93)
    this.morph = reduced ? 1 : clamp((progress - .968) / .031, 0, 1)
    // A narrow screen has headroom above the glyph. Let the sculpture grow
    // into it once the camera clears the wide orbital outline.
    const portrait = 1 - smoothstep(sizes.width / sizes.height, .56, 1.12)
    const compact = (1 - smoothstep(sizes.height, 340, 530)) * (1 - portrait)
    const framing = .14 * portrait - .058 * compact
    this.group.scale.setScalar(.72 + framing * smoothstep(this.morph, .52, 1))
    const uniforms = this.uniforms
    uniforms.uReveal.value = this.reveal
    uniforms.uGather.value = reduced ? 1 : smoothstep(progress, .810, .98)
    uniforms.uMorph.value = this.morph
    uniforms.uMotion.value = reduced ? 0 : 1
    uniforms.uFineMotion.value = this.experience.postProcessing?.level === 2 ? 0 : 1
    uniforms.uTime.value = this.clock
    this.settledTime = progress === 1 ? (this.settledTime ?? 0) + dt : 0
    const calm = smoothstep(this.settledTime, .6, 4.2)
    uniforms.uFlow.value = reduced ? 0 : instagramFlowPulse(this.clock) * (1 - .47 * calm)
    uniforms.uProjection.value = .5 * sizes.height * this.group.scale.x *
      (renderer.instance.getPixelRatio?.() ?? sizes.pixelRatio ?? 1)
    this.particles.visible = this.reveal > .001
    const interactive = this.isInteractive()
    this.updateTurn(dt, interactive, reduced)
    this.installation.update(this.assembly)
    if (this.gpu) this.updateBrush(dt, interactive && !this.drag && !reduced)
  }

  updateTurn(dt, interactive, reduced) {
    const before = this.logoYaw
    if (!interactive) {
      // Return by the shortest turn while the outline releases into the disk.
      // Wrapping at rest is invisible, and prevents unwinding multiple revolutions.
      if (this.drag) this.experience.canvas.classList?.remove('is-turning')
      this.drag = null
      this.yawVelocity = 0
      // Clear latent rotation as soon as its visual weight reaches zero.
      if (this.morph <= .25) this.logoYaw = 0
      else if (Math.abs(this.logoYaw) > Math.PI) this.logoYaw = Math.atan2(Math.sin(this.logoYaw), Math.cos(this.logoYaw))
      this.targetLogoYaw = this.logoYaw
    } else if (reduced) {
      this.logoYaw = this.targetLogoYaw
      this.yawVelocity = 0
    } else {
      // Exact solution of a damped follower with an exponentially decaying
      // release velocity. Position and velocity are independent of refresh rate.
      const follow = 20, friction = 6
      const dragDecay = Math.exp(-follow * dt), coast = Math.exp(-friction * dt)
      const lead = this.yawVelocity / friction
      this.logoYaw += (this.targetLogoYaw + lead - this.logoYaw) * (1 - dragDecay)
        - lead * follow / (follow - friction) * (coast - dragDecay)
      this.targetLogoYaw += lead * (1 - coast)
      this.yawVelocity *= coast
    }
    const speed = interactive ? Math.min(1, Math.abs(this.logoYaw - before) * .24 / Math.max(dt, .001)) : 0
    this.stir = reduced ? 0 : THREE.MathUtils.damp(this.stir, speed, 6, dt)
    this.uniforms.uStir.value = this.stir
    this.model.rotation.y = this.logoYaw * smoothstep(this.morph, .25, 1)
    this.uniforms.uTurnLight.value = reduced ? 0 : Math.sin(this.model.rotation.y) * this.stir
  }

  updateBrush(dt, enabled) {
    const { uVelocity, uAxis, uPointerFrom, uPointer, uActive, uDt, uReset } = this.physics
    if (!this.physicsCooldown && this.physicsResetPending && !this.pointerReady &&
        (!enabled || !this.pointerInside)) return
    uActive.value = 0
    uVelocity.value.set(0, 0, 0)
    if (!enabled || !this.pointerInside) this.pointerReady = this.pointerSampled = false
    else if (!this.pointerSampled || !this.pointer.equals(this.previousPointer)) {
      this.pointerSampled = true
      this.previousPointer.copy(this.pointer)
      const camera = this.experience.camera.instance
      camera.getWorldDirection(this.axis)
      this.model.getWorldPosition(this.center)
      this.plane.setFromNormalAndCoplanarPoint(this.axis, this.center)
      this.raycaster.setFromCamera(this.pointer, camera)
      const hit = this.raycaster.ray.intersectPlane(this.plane, this.hit)
      if (hit && hit.distanceToSquared(this.center) < (2.15 * this.group.scale.x) ** 2) {
        this.model.getWorldQuaternion(this.inverse).invert()
        this.model.getWorldScale(this.worldScale)
        uAxis.value.copy(this.axis).applyQuaternion(this.inverse)
        if (!this.pointerReady) this.previous.copy(hit)
        uPointerFrom.value.subVectors(this.previous, this.center).applyQuaternion(this.inverse).divide(this.worldScale)
        uPointer.value.subVectors(hit, this.center).applyQuaternion(this.inverse).divide(this.worldScale)
        uVelocity.value.subVectors(uPointer.value, uPointerFrom.value).divideScalar(Math.max(dt, .001)).clampLength(0, 8)
        uActive.value = 1
        this.previous.copy(hit)
        this.pointerReady = true
        this.physicsCooldown = uVelocity.value.lengthSq() > .0001 ? 1.24 : Math.max(this.physicsCooldown, dt)
      } else this.pointerReady = false
    }
    if (this.preference.matches || !this.morph) this.physicsCooldown = 0
    if (this.physicsCooldown <= 0) {
      this.uniforms.uOffset.value = this.zeroTexture
      this.uniforms.uParticleVelocity.value = this.zeroTexture
      this.physicsResetPending = true
      uReset.value = 1
      return
    }
    // Reset both variables with one pass before applying a new stroke. Each
    // pass reads only the current render target, never the previous frame pair.
    if (this.physicsResetPending) {
      uReset.value = 1
      this.gpu.compute()
      this.physicsResetPending = false
    }
    uReset.value = 0
    const steps = Math.ceil(dt * 60)
    uDt.value = steps ? dt / steps : 0
    for (let i = 0; i < steps; i++) this.gpu.compute()
    this.uniforms.uOffset.value = this.gpu.getCurrentRenderTarget(this.offset).texture
    this.uniforms.uParticleVelocity.value = this.gpu.getCurrentRenderTarget(this.velocity).texture
    this.physicsCooldown = Math.max(0, this.physicsCooldown - dt)
  }

  destroy() {
    if (this.destroyed) return
    this.destroyed=true
    if(this.prewarmHandle!==null) {
      if(this.prewarmViaIdle && typeof window!=='undefined' && typeof window.cancelIdleCallback==='function') window.cancelIdleCallback(this.prewarmHandle)
      else if(typeof clearTimeout==='function') clearTimeout(this.prewarmHandle)
      this.prewarmHandle=null
    }
    this.onBlur()
    const canvas=this.experience.canvas
    canvas.removeEventListener('pointerdown',this.onDown);canvas.removeEventListener('pointerleave',this.onLeave)
    window.removeEventListener('pointermove',this.onMove);window.removeEventListener('pointerup',this.onUp)
    window.removeEventListener('pointercancel',this.onUp);window.removeEventListener('blur',this.onBlur)
    this.group.removeFromParent()
    this.offset?.material.dispose();this.velocity?.material.dispose()
    this.gpu?.dispose()
    this.linkTexture?.dispose()
    this.restTexture?.dispose()
    this.zeroTexture?.dispose()
    this.geometry?.dispose();this.material?.dispose();this.installation?.destroy()
  }
}
