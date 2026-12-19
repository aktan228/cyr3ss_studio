import * as THREE from 'three'
import { VISIT_STOPS } from './JourneyPath.js'
import { asteroidNumber, asteroidProjects } from '../UI/asteroid-projects.js'

export function hitsOutline(x, y, { projected, triangles }) {
  const side = (a, b) => (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x)
  for (let i = 0; i < triangles.length; i += 3) {
    const a = projected[triangles[i]], b = projected[triangles[i + 1]], c = projected[triangles[i + 2]]
    const ab = side(a, b), bc = side(b, c), ca = side(c, a)
    if (Math.abs(ab + bc + ca) > 1e-6 && (Math.min(ab, bc, ca) >= 0 || Math.max(ab, bc, ca) <= 0)) return true
  }
  return false
}

export function hologramLayout(width, height, { minX, maxX, minY, maxY }) {
  const gap = 18, margin = 24
  const titleWidth = Math.min(width < 680 ? 196 : 220, width - margin * 2)
  const centerX = (minX + maxX) / 2, centerY = (minY + maxY) / 2
  const overlaps = (a, b) => Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x))
    * Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y))
  const asteroid = { x: minX - 4, y: minY - 4, width: maxX - minX + 8, height: maxY - minY + 8 }
  const place = (panelWidth, panelHeight, title, occupied) => {
    const right = maxX + gap, left = minX - gap - panelWidth
    const above = minY - gap - panelHeight, below = maxY + gap
    const top = height < 650 ? 96 : 116
    const bottom = Math.max(top, height - panelHeight - 64)
    const alignedX = title ? maxX - panelWidth * .62 : minX - panelWidth * .38
    const sideY = centerY - panelHeight / 2 + (title ? -34 : 34)
    const choices = title
      ? [[alignedX, above], [right, sideY], [left, sideY], [centerX, below]]
      : [[alignedX, below], [left, sideY], [right, sideY], [centerX - panelWidth, above]]
    let best, bestOverlap = Infinity
    for (const [x, y] of choices) {
      const rect = {
        x: THREE.MathUtils.clamp(x, margin, width - panelWidth - margin),
        y: THREE.MathUtils.clamp(y, top, bottom),
        width: panelWidth, height: panelHeight,
      }
      const overlap = overlaps(rect, asteroid) + (occupied ? 2 * overlaps(rect, occupied) : 0)
      if (overlap < bestOverlap) { best = rect; bestOverlap = overlap }
      if (overlap === 0) break
    }
    return best
  }
  const title = place(titleWidth, 54, true)
  return { ...title, explore: place(144, 50, false, title) }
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
    this.project = this.root.querySelector('.holo-project')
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
      if (this.canExplore()) this.experience.explorePanel?.open(this.index, this.explore)
    }
    this.explore.addEventListener('click', this.onExplore)
  }

  destroy() { this.explore.removeEventListener('click', this.onExplore) }

  canExplore() {
    const { navigation, explorePanel } = this.experience
    return !this.root.hidden && !explorePanel?.isOpen && !navigation.transitioning
      && navigation.progress === VISIT_STOPS[this.index + 1]
  }

  hits(x, y) {
    return this.canExplore() && this.outline && hitsOutline(x, y, this.outline)
  }

  update() {
    const e = this.experience, nav = e.navigation, core = e.world.planetCore
    if (!e.ready || !nav.route || nav.portal?.active || document.hidden) { this.root.hidden = true; return }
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
    this.outline = outline
    const turn = core.fractureUniforms.uShardTurns.value[label]
    this.turn.setFromAxisAngle(this.axis.set(turn.x, turn.y, turn.z), turn.w)
    this.idle.setFromAxisAngle(core.shardAxes[label], t * idleSpeeds[label]).multiply(this.turn)
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
    for (let i = 0; i < outline.offsets.length; i++) {
      this.base.copy(outline.offsets[i]).applyQuaternion(this.idle).add(this.center).applyMatrix4(asset.matrixWorld).project(camera)
      const px = (this.base.x * 0.5 + 0.5) * width, py = (-this.base.y * 0.5 + 0.5) * height
      outline.projected[i].set(px, py)
      minX = Math.min(minX, px)
      maxX = Math.max(maxX, px)
      minY = Math.min(minY, py)
      maxY = Math.max(maxY, py)
    }
    const layout = hologramLayout(width, height, { minX, maxX, minY, maxY })
    const top = layout.y
    this.panel.style.transform = `translate3d(${layout.x}px,${top}px,0) perspective(900px) rotateY(-7deg) rotateZ(-0.7deg)`
    this.panel.style.width = `${layout.width}px`
    this.panel.style.height = `${layout.height}px`
    const lower = layout.explore
    const lowerTop = lower.y
    this.explore.style.transform = `translate3d(${lower.x}px,${lowerTop}px,0) perspective(900px) rotateY(7deg) rotateZ(0.7deg)`
    this.explore.style.width = `${lower.width}px`
    this.explore.style.height = `${lower.height}px`
    this.explore.disabled = nav.transitioning || nav.progress !== VISIT_STOPS[index + 1]
    this.explore.tabIndex = this.explore.disabled ? -1 : 0
    this.exploreTrace.setAttribute('points', panelAnchor(lower, lowerTop, x, y, exploreTilt, this.anchor)
      ? hologramConnector(x, y, this.anchor, outline) : '')
    this.trace.setAttribute('points', panelAnchor(layout, top, x, y, titleTilt, this.anchor)
      ? hologramConnector(x, y, this.anchor, outline) : '')
    if (this.index !== index) {
      this.index = index
      const number = asteroidNumber(index)
      const project = asteroidProjects[index].title
      this.title.textContent = `ASTEROID ${number}`
      this.title.setAttribute('data-text', `ASTEROID ${number}`)
      this.title.setAttribute('aria-label', `ASTEROID ${number}`)
      this.project.textContent = project
      this.explore.setAttribute('aria-label', `Explore asteroid ${number}: ${project}`)
      this.root.setAttribute('aria-label', `Asteroid ${number} linked holographic panel`)
    }
    this.root.style.opacity = opacity
    this.root.hidden = false
  }
}
