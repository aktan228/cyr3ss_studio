import * as THREE from 'three'

export default class SurfaceScanner {
  constructor(experience) {
    this.experience = experience
    this.root = document.createElement('div')
    this.root.className = 'surface-scanner'
    this.root.setAttribute('aria-hidden', 'true')
    this.root.innerHTML = '<svg class="scanner-overlay"><g class="scanner-planes"><polygon class="scanner-rest"/><polygon class="scanner-middle"/><polygon class="scanner-top"/></g><path class="scanner-dimension"/><path class="scanner-leader"/><circle class="scanner-dot" r="2.5"/><g class="scanner-readout"><text class="scanner-id"/><text class="scanner-lift" y="17"/><text class="scanner-range" y="33"/></g></svg>'
    document.body.appendChild(this.root)
    this.svg = this.root.querySelector('svg')
    this.planes = [...this.root.querySelectorAll('polygon')]
    this.dimension = this.root.querySelector('.scanner-dimension')
    this.leader = this.root.querySelector('.scanner-leader')
    this.dot = this.root.querySelector('circle')
    this.readout = this.root.querySelector('.scanner-readout')
    this.id = this.root.querySelector('.scanner-id')
    this.lift = this.root.querySelector('.scanner-lift')
    this.range = this.root.querySelector('.scanner-range')
    this.vector = new THREE.Vector3()
    this.tangent = new THREE.Vector3()
    this.bitangent = new THREE.Vector3()
    this.axis = new THREE.Vector3()
  }

  project(point) {
    this.vector.copy(point).project(this.experience.camera.instance)
    return {
      x: (this.vector.x * 0.5 + 0.5) * this.experience.sizes.width,
      y: (-this.vector.y * 0.5 + 0.5) * this.experience.sizes.height,
    }
  }

  update(tile) {
    if (!tile || !this.experience.ready) {
      this.root.classList.remove('is-active')
      return
    }
    const { width, height } = this.experience.sizes
    this.svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height)
    const state = tile.userData
    this.axis.set(0, Math.abs(state.normal.y) > 0.9 ? 0 : 1, 0)
    if (!this.axis.y) this.axis.x = 1
    this.tangent.crossVectors(this.axis, state.normal).normalize()
    this.bitangent.crossVectors(state.normal, this.tangent).normalize()
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]]
    this.planes.forEach((plane, index) => {
      const center = state.rest.clone().addScaledVector(state.normal, state.lift * index / 2 + 0.035)
      const points = corners.map(([x, y]) => {
        const p = center.clone().addScaledVector(this.tangent, x * 0.255 + y * 0.08).addScaledVector(this.bitangent, y * 0.16)
        const screen = this.project(p)
        return screen.x.toFixed(1) + ',' + screen.y.toFixed(1)
      })
      plane.setAttribute('points', points.join(' '))
    })
    const base = this.project(state.rest)
    const raised = this.project(tile.position)
    this.dimension.setAttribute('d', 'M' + base.x + ' ' + base.y + 'L' + raised.x + ' ' + raised.y + 'M' + (base.x - 4) + ' ' + base.y + 'h8M' + (raised.x - 4) + ' ' + raised.y + 'h8')
    // Screen-clamped annotation stays legible near the planet silhouette.
    const labelX = THREE.MathUtils.clamp(raised.x + 42, 16, Math.max(16, width - 150))
    const labelY = THREE.MathUtils.clamp(raised.y - 48, 94, Math.max(94, height - 100))
    this.leader.setAttribute('d', 'M' + raised.x + ' ' + raised.y + 'L' + (labelX - 10) + ' ' + (labelY + 10) + 'H' + (labelX + 122))
    this.dot.setAttribute('cx', raised.x)
    this.dot.setAttribute('cy', raised.y)
    this.readout.setAttribute('transform', 'translate(' + labelX + ' ' + (labelY - 3) + ')')
    this.id.textContent = 'C3 / ' + tile.name.toUpperCase().replace('_', '-')
    this.lift.textContent = 'LIFT  ' + state.lift.toFixed(3) + ' u'
    this.range.textContent = 'RANGE ' + tile.position.distanceTo(this.experience.camera.instance.position).toFixed(2) + ' u'
    this.root.classList.add('is-active')
  }

  destroy() { this.root.remove() }
}
