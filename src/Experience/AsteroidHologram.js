import * as THREE from 'three'
import { VISIT_STOPS } from './JourneyPath.js'

export function hologramLayout(width, height, x, y, radius) {
  const panelWidth = Math.min(width < 680 ? 196 : 220, width - 64)
  const panelHeight = 54
  const left = THREE.MathUtils.clamp(x + radius * 0.65 + 24, 32, width - panelWidth - 24)
  const top = THREE.MathUtils.clamp(y - radius * 0.65 - panelHeight - 20, 116, Math.max(116, height - panelHeight - 28))
  const explore = {
    x: THREE.MathUtils.clamp(x - radius * 0.65 - 164, 32, width - 168),
    y: THREE.MathUtils.clamp(y + radius * 0.65 + 20, 116, Math.max(116, height - 158)),
    width: 144, height: 50,
  }
  return { x: left, y: top, width: panelWidth, height: panelHeight, explore }

}

// Leave the center of the rock clear; each connector stops on its own side.
export function hologramConnector(x, y, endX, endY, radius) {
  const dx = endX - x, dy = endY - y
  const distance = Math.hypot(dx, dy)
  if (distance < 1) return ''
  const offset = Math.min(radius * 0.68 + 8, distance * 0.72)
  const startX = x + dx / distance * offset
  const startY = y + dy / distance * offset
  const elbowY = endY + (startY > endY ? 12 : startY < endY ? -12 : 0)
  return `${startX},${startY} ${endX},${elbowY} ${endX},${endY}`
}

export default class AsteroidHologram {
  constructor(experience) {
    this.experience = experience
    this.root = document.querySelector('#asteroid-hologram')
    this.panel = this.root.querySelector('.holo-panel')
    this.title = this.root.querySelector('.holo-title')
    this.explore = this.root.querySelector('.holo-explore')
    this.exploreTrace = this.root.querySelector('.holo-explore-leader')
    this.trace = this.root.querySelector('.holo-leader')
    this.point = new THREE.Vector3()
    this.base = new THREE.Vector3()
    this.edge = new THREE.Vector3()
    this.right = new THREE.Vector3()
    this.index = -1
    this.onExplore = event => {
      event.preventDefault()
      if (!this.root.hidden) this.experience.explorePanel?.open(this.index, this.explore)
    }
    this.explore.addEventListener('click', this.onExplore)
  }

  destroy() { this.explore.removeEventListener('click', this.onExplore) }

  update() {
    const e = this.experience, nav = e.navigation, core = e.world.planetCore
    if (!e.ready || !nav.route || document.hidden) { this.root.hidden = true; return }
    let index = 0
    for (let i = 1; i < 3; i++) if (Math.abs(nav.progress - VISIT_STOPS[i + 1]) < Math.abs(nav.progress - VISIT_STOPS[index + 1])) index = i
    const opacity = THREE.MathUtils.smoothstep(1 - Math.abs(nav.progress - VISIT_STOPS[index + 1]) / 0.045, 0, 1)
    if (opacity < 0.01 || !core.fractureAsset?.visible) { this.root.hidden = true; return }
    const target = nav.route.targets[index], camera = e.camera.instance
    core.model.updateWorldMatrix(true, false)
    const targets = core.fractureUniforms.uShardTargets.value
    let label = 0, distance = Infinity
    for (let i = 0; i < 3; i++) {
      const d = this.base.copy(targets[i]).applyMatrix4(core.model.matrixWorld).distanceToSquared(target)
      if (d < distance) { distance = d; label = i }
    }
    // Track the actual bobbing center used by the asteroid vertex shader.
    const t = core.fractureUniforms.uIdleTime.value, phase = label * 2.1
    this.point.set((Math.sin(t * 0.37 + phase) - Math.sin(phase)) * 0.025,
      (Math.sin(t * 0.51 + phase) - Math.sin(phase)) * 0.035,
      (Math.cos(t * 0.29 + phase) - Math.cos(phase)) * 0.018)
    this.point.add(targets[label]).applyMatrix4(core.model.matrixWorld)
    camera.updateMatrixWorld(true)
    this.right.set(1, 0, 0).applyQuaternion(camera.quaternion)
    this.edge.copy(this.point).addScaledVector(this.right, 1.5).project(camera)
    this.point.project(camera)
    if (this.point.z < -1 || this.point.z > 1 || Math.abs(this.point.x) > 1.15 || Math.abs(this.point.y) > 1.15) { this.root.hidden = true; return }
    const { width, height } = e.sizes
    const x = (this.point.x * 0.5 + 0.5) * width, y = (-this.point.y * 0.5 + 0.5) * height
    const radius = Math.abs(this.edge.x - this.point.x) * width * 0.5
    const layout = hologramLayout(width, height, x, y, radius)
    const floating = core.motionPreference.matches ? 0 : Math.sin(t * 0.75 + index) * 4
    const top = layout.y + floating
    this.panel.style.transform = `translate3d(${layout.x}px,${top}px,0) perspective(900px) rotateY(-7deg) rotateZ(-0.7deg)`
    this.panel.style.width = `${layout.width}px`
    this.panel.style.height = `${layout.height}px`
    const lower = layout.explore
    const lowerTop = lower.y - floating * 0.65
    this.explore.style.transform = `translate3d(${lower.x}px,${lowerTop}px,0) perspective(900px) rotateY(7deg) rotateZ(0.7deg)`
    this.explore.style.width = `${lower.width}px`
    this.explore.style.height = `${lower.height}px`
    this.explore.tabIndex = opacity > 0.8 ? 0 : -1
    const lowerEndX = THREE.MathUtils.clamp(x, lower.x, lower.x + lower.width)
    const lowerEndY = THREE.MathUtils.clamp(y, lowerTop, lowerTop + lower.height)
    this.exploreTrace.setAttribute('points', hologramConnector(x, y, lowerEndX, lowerEndY, radius))
    const endX = THREE.MathUtils.clamp(x, layout.x, layout.x + layout.width)
    const endY = THREE.MathUtils.clamp(y, top, top + layout.height)
    this.trace.setAttribute('points', hologramConnector(x, y, endX, endY, radius))
    if (this.index !== index) {
      this.index = index
      const number = String(index + 1).padStart(2, '0')
      this.title.textContent = `ASTEROID ${number}`
      this.title.setAttribute('data-text', `ASTEROID ${number}`)
      this.title.setAttribute('aria-label', `ASTEROID ${number}`)
      this.explore.setAttribute('aria-label', `Explore asteroid ${number}`)
      this.root.setAttribute('aria-label', `Asteroid ${number} linked holographic panel`)
    }
    this.root.style.opacity = opacity
    this.root.hidden = false
  }
}
