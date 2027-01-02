import * as THREE from 'three'
import { Config } from './Config.js'
import { VISIT_STOPS } from './JourneyPath.js'

const threeVectors = () => Array.from({ length: 3 }, () => new THREE.Vector3())

// During uBurst the fissure is already fully open. Match the three quadratic
// centre paths in FractureMotion so a stationary camera can see the release.
function burstCenter(out, core, i, t) {
  const u = core.fractureUniforms
  return out.copy(core.shardCenters[i]).lerp(u.uOpeningOrigin.value, -.24)
    .multiplyScalar((1 - t) ** 2)
    .addScaledVector(u.uBurstTargets.value[i], 2 * t * (1 - t))
    .addScaledVector(u.uShardTargets.value[i], t * t)
}

// Reproject the current depth buffer. No previous images are stored, so
// reversing a flight doesn't leave a copy of the last frame on screen.
export default class LensMotion {
  constructor() {
    this.uniforms = {
      uInvProjection: { value: new THREE.Matrix4() },
      uViewToPrevious: { value: new THREE.Matrix4() },
      uShutter: { value: 0 },
      uTrailLimit: { value: 0 },
      uDispersion: { value: 0 },
      uBurstMotion: { value: false },
      uCenters: { value: threeVectors() },
      uShifts: { value: threeVectors() },
    }
    this.previousVP = new THREE.Matrix4()
    this.previousPosition = new THREE.Vector3()
    this.previousRotation = new THREE.Quaternion()
    this.localToView = new THREE.Matrix4()
    this.reset()
  }

  reset() {
    this.phase = null
    this.rush = 0
    this.uniforms.uShutter.value = this.uniforms.uDispersion.value = 0
    this.uniforms.uBurstMotion.value = false
  }

  update(experience, level, ripple) {
    const { navigation, time, camera, world, sizes, intro, contactPanel, explorePanel } = experience
    const { portal, progress, reducedMotion, transitioning } = navigation
    const view = camera.instance
    const dt = time.delta
    const optics = Config.optics
    // A scrub may reach its interim target and park the camera in this
    // very frame. Its last step is real motion, except at a chapter stop.
    const scrubbing = progress !== this.previousProgress && !VISIT_STOPS.includes(progress)
    const active = intro.active || portal.active || transitioning || scrubbing
    this.previousProgress = progress
    if (!active || reducedMotion.matches || camera.isDragging || ripple || level >= 2 ||
      contactPanel?.isOpen || explorePanel?.isOpen || !(dt > 0 && dt < 64)) {
      this.reset()
      return 0
    }

    const phase = intro.active ? 'intro' : portal.active ? (portal.showInstagram ? 'logo' : 'gate') : 'journey'
    const core = world.planetCore
    const burst = core.fractureUniforms.uBurst.value
    const distance = view.position.distanceTo(this.previousPosition)
    const angle = view.quaternion.angleTo(this.previousRotation)
    const deltaBurst = Math.abs(burst - this.previousBurst)
    const u = this.uniforms
    view.updateMatrixWorld()
    // Cuts, skips and portal handoffs are never velocities.
    if (phase !== this.phase || distance > 9 || angle > .65 || deltaBurst > .3) {
      this.reset()
    } else {
      u.uInvProjection.value.copy(view.projectionMatrixInverse)
      u.uViewToPrevious.value.multiplyMatrices(this.previousVP, view.matrixWorld)
      u.uBurstMotion.value = deltaBurst > .00001 && core.fracturesReady
      if (u.uBurstMotion.value) {
        core.fractureAsset.updateWorldMatrix(true, false)
        this.localToView.multiplyMatrices(view.matrixWorldInverse, core.fractureAsset.matrixWorld)
        for (let i = 0; i < 3; i++) {
          const current = burstCenter(u.uCenters.value[i], core, i, burst).applyMatrix4(this.localToView)
          burstCenter(u.uShifts.value[i], core, i, this.previousBurst).applyMatrix4(this.localToView).sub(current)
        }
      }
      const speed = Math.max(distance / (intro.active ? 54 : 8), angle / 1.25, deltaBurst / 1.6) * 1000 / dt
      const target = THREE.MathUtils.smoothstep(speed, .18, 1)
      this.rush = THREE.MathUtils.damp(this.rush, target, 14, dt / 1000)
      const scale = sizes.pixelRatio * THREE.MathUtils.clamp(Math.min(sizes.width, sizes.height) / 720, .65, 1.3)
      u.uTrailLimit.value = Math.min(level ? 4 : 8, (level ? 3 : 6) * scale)
      u.uShutter.value = Math.max(0, optics.motionBlurMs) / dt
      u.uDispersion.value = level ? 0 : sizes.pixelRatio * this.rush * optics.chromaticAberrationPx
    }

    this.previousVP.multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse)
    this.previousPosition.copy(view.position)
    this.previousRotation.copy(view.quaternion)
    this.previousBurst = burst
    this.phase = phase
    return this.rush * optics.atmosphereBlur
  }
}
