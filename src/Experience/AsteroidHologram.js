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

const idleSpeeds = [0.12, -0.085, 0.105]

function panelAnchor(panel, top, x, y, tilt, anchor) {
  const halfWidth = panel.width / 2, halfHeight = panel.height / 2
  const cx = panel.x + halfWidth, cy = top + halfHeight
  const dx = x - cx, dy = y - cy
  const scale = Math.max(Math.abs(dx) / halfWidth, Math.abs(dy) / halfHeight)
  if (scale <= 1) return false
  const px = dx / scale, py = dy / scale
  // Match the clipped corners and the same transforms applied to the panel.
  const cutTopRight = Math.max(0, px - py - halfWidth - halfHeight + 10) / 2
  const cutBottomLeft = Math.max(0, py - px - halfWidth - halfHeight + 8) / 2
  const localX = px - cutTopRight + cutBottomLeft
  const localY = py + cutTopRight - cutBottomLeft
  const c = Math.cos(tilt.roll), s = Math.sin(tilt.roll)
  const turnedX = localX * c - localY * s
  const perspective = 900 / (900 + turnedX * Math.sin(tilt.yaw))
  anchor.set(cx + perspective * turnedX * Math.cos(tilt.yaw), cy + perspective * (localX * s + localY * c))
  return true
}

const titleTilt = { yaw: THREE.MathUtils.degToRad(-7), roll: THREE.MathUtils.degToRad(-0.7) }
const exploreTilt = { yaw: -titleTilt.yaw, roll: -titleTilt.roll }

// Find the last intersection with a projected edge on the way to the panel.
export function hologramConnector(x, y, anchor, outline) {
  const dx = anchor.x - x, dy = anchor.y - y
  const distance = Math.hypot(dx, dy)
  if (distance < 2) return ''
  let exit = 0
  for (let i = 0; i < outline.edges.length; i += 2) {
    const a = outline.projected[outline.edges[i]], b = outline.projected[outline.edges[i + 1]]
    const ex = b.x - a.x, ey = b.y - a.y
    const cross = dx * ey - dy * ex
    if (Math.abs(cross) < 1e-6) continue
    const alongEdge = ((a.x - x) * dy - (a.y - y) * dx) / cross
    if (alongEdge >= 0 && alongEdge <= 1) {
      exit = Math.max(exit, ((a.x - x) * ey - (a.y - y) * ex) / cross)
    }
  }
  const gap = distance * (1 - exit)
  if (exit === 0 || gap < 2) return ''
  const startX = x + dx * exit, startY = y + dy * exit
  const elbowY = anchor.y + Math.sign(dy) * -Math.min(12, Math.abs(anchor.y - startY) * 0.5)
  return `${startX},${startY} ${anchor.x},${elbowY} ${anchor.x},${anchor.y}`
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
    this.center = new THREE.Vector3()
    this.base = new THREE.Vector3()
    this.turn = new THREE.Quaternion()
    this.idle = new THREE.Quaternion()
    this.axis = new THREE.Vector3()
    this.anchor = new THREE.Vector2()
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
    const asset = core.fractureAsset
    asset.updateWorldMatrix(true, false)
    const targets = core.fractureUniforms.uShardTargets.value
    let label = 0, distance = Infinity
    for (let i = 0; i < 3; i++) {
      const d = this.base.copy(targets[i]).applyMatrix4(asset.matrixWorld).distanceToSquared(target)
      if (d < distance) { distance = d; label = i }
    }
    // Track the actual bobbing center used by the asteroid vertex shader.
    const t = core.fractureUniforms.uIdleTime.value, phase = label * 2.1
    this.center.set((Math.sin(t * 0.37 + phase) - Math.sin(phase)) * 0.025,
      (Math.sin(t * 0.51 + phase) - Math.sin(phase)) * 0.035,
      (Math.cos(t * 0.29 + phase) - Math.cos(phase)) * 0.018)
    this.center.add(targets[label])
    camera.updateMatrixWorld(true)
    this.point.copy(this.center).applyMatrix4(asset.matrixWorld).project(camera)
    if (this.point.z < -1 || this.point.z > 1 || Math.abs(this.point.x) > 1.15 || Math.abs(this.point.y) > 1.15) { this.root.hidden = true; return }
    const { width, height } = e.sizes
    const x = (this.point.x * 0.5 + 0.5) * width, y = (-this.point.y * 0.5 + 0.5) * height
    // The labels appear after the fragments have reached their final formation.
    const outline = core.shardOutlines[label]
    const turn = core.fractureUniforms.uShardTurns.value[label]
    this.turn.setFromAxisAngle(this.axis.set(turn.x, turn.y, turn.z), turn.w)
    this.idle.setFromAxisAngle(core.shardAxes[label], t * idleSpeeds[label]).multiply(this.turn)
    let radius = 0, minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
    for (let i = 0; i < outline.offsets.length; i++) {
      this.base.copy(outline.offsets[i]).applyQuaternion(this.idle).add(this.center).applyMatrix4(asset.matrixWorld).project(camera)
      const px = (this.base.x * 0.5 + 0.5) * width, py = (-this.base.y * 0.5 + 0.5) * height
      outline.projected[i].set(px, py)
      radius = Math.max(radius, Math.abs(px - x), Math.abs(py - y))
      minX = Math.min(minX, px)
      maxX = Math.max(maxX, px)
      minY = Math.min(minY, py)
      maxY = Math.max(maxY, py)
    }
    const layout = hologramLayout(width, height, x, y, radius)
    const floating = core.motionPreference.matches ? 0 : Math.sin(t * 0.75 + index) * 4
    const above = minY - layout.height - 16
    const right = maxX + 16
    if (above < 116 && right + layout.width <= width - 24) layout.x = Math.max(layout.x, right)
    const top = THREE.MathUtils.clamp(above >= 116 ? Math.min(layout.y + floating, above) : layout.y + floating,
      116, Math.max(116, height - layout.height - 28))
    this.panel.style.transform = `translate3d(${layout.x}px,${top}px,0) perspective(900px) rotateY(-7deg) rotateZ(-0.7deg)`
    this.panel.style.width = `${layout.width}px`
    this.panel.style.height = `${layout.height}px`
    const lower = layout.explore
    const below = maxY + 16
    const left = minX - lower.width - 16
    if (below > height - lower.height - 32 && left >= 32) lower.x = Math.min(lower.x, left)
    const lowerTop = below <= height - lower.height - 32
      ? Math.max(lower.y - floating * 0.65, below) : lower.y - floating * 0.65
    this.explore.style.transform = `translate3d(${lower.x}px,${lowerTop}px,0) perspective(900px) rotateY(7deg) rotateZ(0.7deg)`
    this.explore.style.width = `${lower.width}px`
    this.explore.style.height = `${lower.height}px`
    this.explore.tabIndex = opacity > 0.8 ? 0 : -1
    this.exploreTrace.setAttribute('points', panelAnchor(lower, lowerTop, x, y, exploreTilt, this.anchor)
      ? hologramConnector(x, y, this.anchor, outline) : '')
    this.trace.setAttribute('points', panelAnchor(layout, top, x, y, titleTilt, this.anchor)
      ? hologramConnector(x, y, this.anchor, outline) : '')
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
