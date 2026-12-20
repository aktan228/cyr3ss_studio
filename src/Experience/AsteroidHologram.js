import * as THREE from 'three'
import { shardIdle } from './World/FractureMotion.js'
import { VISIT_STOPS } from './JourneyPath.js'
import { asteroidNumber, asteroidProjects } from '../UI/asteroid-projects.js'

// Keep subpixel movement but avoid long SVG strings from floating-point noise.
const pixel = value => Math.round(value * 16) / 16

export function hitsOutline(x, y, { projected, triangles }) {
  const side = (a, b) => (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x)
  for (let i = 0; i < triangles.length; i += 3) {
    const a = projected[triangles[i]], b = projected[triangles[i + 1]], c = projected[triangles[i + 2]]
    const ab = side(a, b), bc = side(b, c), ca = side(c, a)
    if (Math.abs(ab + bc + ca) > 1e-6 && (Math.min(ab, bc, ca) >= 0 || Math.max(ab, bc, ca) <= 0)) return true
  }
  return false
}

export function hologramLayout(width, height, { minX, maxX, minY, maxY }, safe = {}) {
  // Pick the layout by viewport, never by a rotating face crossing a pixel
  // threshold. Only the leader endpoints follow the silhouette exactly.
  const compact = height <= 540
  const stacked = width / height < 1.22 || width < 710 && !compact
  const railAtBottom = width / height <= .8 || (width <= 760 && height >= width)
  const sideMargin = (railAtBottom ? 20 : compact ? 64 : 86) + (safe.left || 0)
  const margin = width < 600 ? 20 : 32
  const right = margin + (safe.right || 0)
  const titleWidth = Math.min(compact ? 157 : 215, width - margin - right)
  const buttonWidth = compact ? 117 : 142
  const cx = (minX + maxX) * .5
  const cy = (minY + maxY) * .5
  const top = Math.max(compact ? 68 : 96, (safe.top || 0) + 58)
  const gap = Math.min(54, height * .058)
  const reserve = Math.max(stacked ? (height < 620 ? 88 : 114) : 58,
    (safe.bottom || 0) + (railAtBottom ? 78 : 48))
  const fit = THREE.MathUtils.clamp
  const tx = stacked ? cx + width * .23 - titleWidth / 2 : Math.max(maxX + gap, width * .686)
  const ty = stacked ? minY - gap - 54 : cy - height * .19 - 27
  const bx = stacked ? cx - width * .23 - buttonWidth / 2 : Math.min(minX - gap - buttonWidth, width * .31 - buttonWidth)
  const buttonBottom = height - reserve - 46
  // Slide below a displaced silhouette as the left-hand gutter closes.
  const sideRoom = minX - Math.max(sideMargin, margin) - buttonWidth
  const avoid = 1 - THREE.MathUtils.smoothstep(sideRoom, 0, gap)
  const by = stacked ? maxY + gap : THREE.MathUtils.lerp(cy + height * .19 - 23,
    Math.min(buttonBottom, maxY + gap), avoid)
  return {
    x: fit(tx, margin, width - titleWidth - right),
    y: fit(ty, top, height * .5 - 56),
    width: titleWidth, height: 54,
    explore: {
      x: fit(bx, Math.max(sideMargin, margin), width - buttonWidth - right),
      y: fit(by, Math.min(height * .5 + 8, buttonBottom), buttonBottom),
      width: buttonWidth, height: 46,
    },
  }
}

function panelAnchor(panel, x, y, anchor) {
  const cx = panel.x + panel.width / 2, cy = panel.y + panel.height / 2
  const dx = x - cx, dy = y - cy
  const scale = Math.max(Math.abs(dx) * 2 / panel.width, Math.abs(dy) * 2 / panel.height)
  if (scale <= 1) return false
  anchor.set(cx + dx / scale, cy + dy / scale)
  return true
}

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
  return `${pixel(startX)},${pixel(startY)} ${pixel(anchor.x)},${pixel(elbowY)} ${pixel(anchor.x)},${pixel(anchor.y)}`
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
    this.clipFromLocal = new THREE.Matrix4()
    this.modelFromHull = new THREE.Matrix4()
    this.unitScale = new THREE.Vector3(1, 1, 1)
    this.anchor = new THREE.Vector2()
    this.index = -1
    this.pointer = new THREE.Vector2()
    this.onMove = event => {
      if (event.pointerType === 'touch' || event.buttons || !this.canExplore()) return
      this.pointer.set(event.clientX, event.clientY)
      this.cursorDirty = true
    }
    this.onLeave = () => {
      this.cursorDirty = false
      this.hovering = false
      this.experience.canvas?.classList?.remove('over-fragment')
    }
    experience.canvas?.addEventListener('pointermove', this.onMove, { passive: true })
    experience.canvas?.addEventListener('pointerleave', this.onLeave)
    this.onExplore = event => {
      event.preventDefault()
      if (this.canExplore()) this.experience.explorePanel?.open(this.index, this.explore)
    }
    this.explore.addEventListener('click', this.onExplore)
    this.onMagnet = event => {
      this.touchInput = event.pointerType === 'touch'
      const rect = this.previousButton
      if (!rect || event.pointerType === 'touch' || this.experience.navigation.reducedMotion?.matches) return
      const dx = Math.tanh(((event.clientX - rect.x) / rect.width - .5) * 2.35)
      const dy = Math.tanh(((event.clientY - rect.y) / rect.height - .5) * 2.35)
      this.explore.style.setProperty('--pull-x', (dx * 4.8).toFixed(1) + 'px')
      this.explore.style.setProperty('--pull-y', (dy * 2.6).toFixed(1) + 'px')
    }
    this.clearMagnet = () => {
      this.explore.style.removeProperty?.('--pull-x')
      this.explore.style.removeProperty?.('--pull-y')
    }
    this.onButtonPointer = event => {
      this.touchInput = event.pointerType === 'touch'
      if (this.touchInput) this.clearMagnet()
    }
    this.explore.addEventListener('pointerdown', this.onButtonPointer)
    this.explore.addEventListener('pointermove', this.onMagnet)
    this.explore.addEventListener('pointerleave', this.clearMagnet)
  }

  destroy() {
    this.onLeave()
    this.experience.canvas?.removeEventListener('pointermove', this.onMove)
    this.experience.canvas?.removeEventListener('pointerleave', this.onLeave)
    this.explore.removeEventListener('click', this.onExplore)
    this.explore.removeEventListener('pointerdown', this.onButtonPointer)
    this.explore.removeEventListener('pointermove', this.onMagnet)
    this.explore.removeEventListener('pointerleave', this.clearMagnet)
  }

  canExplore() {
    const { navigation, explorePanel, contactPanel } = this.experience
    return !this.root.hidden && !explorePanel?.isOpen && !contactPanel?.isOpen && !navigation.transitioning
      && navigation.progress === VISIT_STOPS[this.index + 1]
  }

  hits(x, y) {
    return this.canExplore() && this.outline && hitsOutline(x, y, this.outline)
  }

  place(node, rect, follow) {
    const previous = node === this.panel ? this.previousName : this.previousButton
    if (previous && follow < 1) {
      rect.x = THREE.MathUtils.lerp(previous.x, rect.x, follow)
      rect.y = THREE.MathUtils.lerp(previous.y, rect.y, follow)
    }
    if (node === this.panel) this.previousName = rect
    else this.previousButton = rect
    const transform = 'translate3d(' + pixel(rect.x) + 'px,' + pixel(rect.y) + 'px,0)'
    if (node.style.transform !== transform) node.style.transform = transform
    if (!previous || previous.width !== rect.width || previous.height !== rect.height) {
      node.style.width = rect.width + 'px'
      node.style.height = rect.height + 'px'
    }
  }

  hide() {
    if (this.root.hidden) return
    this.clearMagnet()
    const light = this.experience.world.planetCore.inspectLight?.value
    if (light) light.w = 0
    this.moveFocusToRail()
    this.root.hidden = true
    this.onLeave()
  }

  moveFocusToRail() {
    const { navigation, contactPanel, explorePanel } = this.experience
    if (document.activeElement !== this.explore || contactPanel?.isOpen || explorePanel?.isOpen) return
    navigation.steps?.[this.index + 1]?.focus({ preventScroll: true })
  }

  update() {
    const e = this.experience, nav = e.navigation, core = e.world.planetCore
    if (this.hovering && (!this.canExplore() || e.camera.isDragging)) {
      this.onLeave()
    }
    if (!e.ready || !nav.route || document.hidden) return this.hide()
    let index = 0
    for (let i = 1; i < 3; i++) if (Math.abs(nav.progress - VISIT_STOPS[i + 1]) < Math.abs(nav.progress - VISIT_STOPS[index + 1])) index = i
    const stop = VISIT_STOPS[index + 1]
    const span = Math.abs(stop - VISIT_STOPS[index + (nav.progress < stop ? 0 : 2)])
    const remaining = Math.abs(nav.progress - stop) / span
    const approaching = nav.targetProgress === stop
    const quiet = !nav.transitioning || nav.reducedMotion?.matches ? 1
      : 1 - THREE.MathUtils.smoothstep(Math.abs(nav.flight?.velocity ?? 0), .43, 1.28)
    const opacity = (1 - THREE.MathUtils.smoothstep(remaining, .005, approaching ? .13 : .067)) * quiet
    if (opacity < 0.01 || !core.fractureAsset?.visible || !core.shardOutlines) return this.hide()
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
    const angle = shardIdle(label, core.fractureUniforms.uIdleTime.value, this.center)
    this.center.add(targets[label])
    camera.updateMatrixWorld(true)
    this.point.copy(this.center).applyMatrix4(asset.matrixWorld).project(camera)
    if (this.point.z < -1 || this.point.z > 1 || Math.abs(this.point.x) > 1.15 || Math.abs(this.point.y) > 1.15) return this.hide()
    const { width, height } = e.sizes
    const x = (this.point.x * 0.5 + 0.5) * width, y = (-this.point.y * 0.5 + 0.5) * height
    // The labels appear after the fragments have reached their final formation.
    const outline = core.shardOutlines[label]
    this.outline = outline
    const turn = core.fractureUniforms.uShardTurns.value[label]
    this.turn.setFromAxisAngle(this.axis.set(turn.x, turn.y, turn.z), turn.w)
    this.idle.setFromAxisAngle(core.shardAxes[label], angle).multiply(this.turn)
    // One homogeneous transform per hull vertex. The hit area and both
    // leaders share the same projected coordinates.
    this.modelFromHull.compose(this.center, this.idle, this.unitScale)
    this.clipFromLocal.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      .multiply(asset.matrixWorld).multiply(this.modelFromHull)
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
    for (let i = 0; i < outline.offsets.length; i++) {
      this.base.copy(outline.offsets[i]).applyMatrix4(this.clipFromLocal)
      const px = (this.base.x * 0.5 + 0.5) * width, py = (-this.base.y * 0.5 + 0.5) * height
      outline.projected[i].set(px, py)
      minX = Math.min(minX, px)
      maxX = Math.max(maxX, px)
      minY = Math.min(minY, py)
      maxY = Math.max(maxY, py)
    }
    if (this.cursorDirty && this.canExplore() && !e.camera.isDragging) {
      this.cursorDirty = false
      const { x: px, y: py } = this.pointer
      this.hovering = px >= minX && px <= maxX && py >= minY && py <= maxY && this.hits(px, py)
      e.canvas.classList.toggle('over-fragment', this.hovering)
    } else if (this.hovering && (this.pointer.x < minX || this.pointer.x > maxX
      || this.pointer.y < minY || this.pointer.y > maxY)) {
      this.onLeave()
    }
    const highlighted = this.explore.matches?.(':focus-visible') ||
      (this.experience.navigation.progress === stop && this.explore.matches?.(':hover') && !this.touchInput)
    const light = core.inspectLight?.value
    if (light) {
      const dt = Math.min(e.time.delta, 64) / 1000
      const active = (highlighted || this.hovering) && this.canExplore() && !nav.reducedMotion.matches && !e.camera.isDragging
      const dpr = e.renderer?.instance.getPixelRatio?.() ?? e.sizes.pixelRatio
      if (active) {
        const follow = light.w < .01 ? 1 : 1 - Math.exp(-dt * 19)
        light.x += ((highlighted ? x : this.pointer.x) * dpr - light.x) * follow
        light.y += ((height - (highlighted ? y : this.pointer.y)) * dpr - light.y) * follow
      }
      const radius = Math.min(width, height) * dpr * (highlighted ? .37 : .19)
      light.z = light.w < .01 ? radius : THREE.MathUtils.damp(light.z, radius, 12, dt)
      light.w = THREE.MathUtils.damp(light.w, active ? (highlighted ? .58 : 1) : 0, active ? 11 : 7, dt)
    }
    if ((width !== this.width || height !== this.height) && typeof getComputedStyle === 'function') {
      const style = getComputedStyle(this.root)
      const inset = edge => parseFloat(style.getPropertyValue('--safe-' + edge)) || 0
      this.safe = { top: inset('top'), bottom: inset('bottom'), left: inset('left'), right: inset('right') }
    }
    const layout = hologramLayout(width, height, { minX, maxX, minY, maxY }, this.safe)
    const lower = layout.explore
    const snap = this.root.hidden || this.index !== index || this.width !== width || this.height !== height
    const rate = e.camera.isDragging ? .019 : approaching && nav.transitioning ? .014 : .008
    const follow = snap || nav.reducedMotion?.matches ? 1 : 1 - Math.exp(-rate * (e.time?.delta ?? 16))
    this.width = width
    this.height = height
    this.place(this.panel, layout, follow)
    const pinned = !snap && (highlighted || e.camera.isDragging)
    this.place(this.explore, lower, pinned ? 0 : follow)
    const leaving = nav.transitioning && !approaching
    if (leaving !== this.leaving) {
      this.leaving = leaving
      this.root.classList?.toggle('is-departing', leaving)
      if (leaving || nav.reducedMotion?.matches) this.clearMagnet()
    }
    const disabled = nav.transitioning || nav.progress !== stop
    if (disabled) this.moveFocusToRail()
    if (this.explore.disabled !== disabled || this.explore.tabIndex !== (disabled ? -1 : 0)) {
      this.explore.disabled = disabled
      this.explore.tabIndex = disabled ? -1 : 0
    }
    this.drawLeader(this.exploreTrace, lower, x, y, outline)
    this.drawLeader(this.trace, layout, x, y, outline)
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
    if (this.opacity !== opacity) {
      this.root.style.opacity = opacity
      this.opacity = opacity
    }
    this.root.hidden = false
  }

  drawLeader(node, rect, x, y, outline) {
    const points = panelAnchor(rect, x, y, this.anchor)
      ? hologramConnector(x, y, this.anchor, outline) : ''
    if (node.getAttribute?.('points') !== points) node.setAttribute('points', points)
  }
}
