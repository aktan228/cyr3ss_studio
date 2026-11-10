import * as THREE from 'three'

export function warpRush(progress, reduced = false) {
  return reduced ? 0 : THREE.MathUtils.smootherstep(progress, .24, .34)
    * (1 - THREE.MathUtils.smootherstep(progress, .39, .48))
}

// Reveal stationary arrivals, not the hidden assembly of a group in the distance.
export function shardRouteReveal(progress, visit) {
  if (progress <= .26) return 1
  const range = [[.32, .355], [.52, .62], [.70, .77]][visit]
  return THREE.MathUtils.smootherstep(progress, ...range)
}

export default class JourneyWarp {
  constructor(experience) {
    this.root = new THREE.Group()
    this.root.name = 'HOME departure / linear spatial slip'
    this.root.visible = false
    experience.camera.instance.add(this.root)
    this.camera = experience.camera.instance
    this.sizes = experience.sizes
    this.count = experience.sizes.width < 768 ? 110 : 220
    this.seeds = new Float32Array(this.count * 4)
    this.geometry = new THREE.BufferGeometry()
    this.lineGeometry = new THREE.BufferGeometry()
    this.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.count * 3), 3).setUsage(THREE.DynamicDrawUsage))
    this.lineGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.count * 6), 3).setUsage(THREE.DynamicDrawUsage))
    const colors = new Float32Array(this.count * 6)
    let seed = 72341
    const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296 }
    for (let i = 0; i < this.count; i++) {
      // Independent Cartesian samples: no polar shell, angular ordering,
      // vanishing point or empty central tunnel.
      const x = random() * 3 - 1.5, y = random() * 2.8 - 1.4
      const speed = .45 + random() * .9, brightness = .35 + random() * .65
      this.seeds.set([x, y, speed, brightness], i * 4)
      colors.set([.035 * brightness, .08 * brightness, .14 * brightness,
        .72 * brightness, .85 * brightness, brightness], i * 6)
    }
    this.lineGeometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    this.lineMaterial = new THREE.LineBasicMaterial({vertexColors:true, transparent:true, opacity:0, blending:THREE.AdditiveBlending, depthWrite:false, depthTest:false})
    this.pointMaterial = new THREE.ShaderMaterial({
      uniforms: {uOpacity:{value:0},uPixelRatio:{value:experience.sizes.pixelRatio ?? 1}},
      vertexShader:`uniform float uPixelRatio;
        void main(){gl_PointSize=3.5*uPixelRatio;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
      fragmentShader:`uniform float uOpacity;
        void main(){float r=length(gl_PointCoord-.5)*2.0;if(r>1.0)discard;
          float light=exp(-r*r*7.0)*(1.0-smoothstep(.7,1.0,r));
          gl_FragColor=vec4(vec3(.78,.88,1.0),light*uOpacity);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,depthTest:false,
    })
    this.lines = new THREE.LineSegments(this.lineGeometry, this.lineMaterial)
    this.points = new THREE.Points(this.geometry, this.pointMaterial)
    this.lines.frustumCulled = this.points.frustumCulled = false
    this.root.add(this.lines, this.points)
  }

  update(progress, reduced = false) {
    const rush = warpRush(progress, reduced)
    this.root.visible = rush > .0001
    if (!this.root.visible) return rush
    const positions = this.geometry.attributes.position, trails = this.lineGeometry.attributes.position
    const travel = (progress - .24) * 32
    const depth = 16
    const halfHeight = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * depth
    const halfWidth = halfHeight * this.camera.aspect
    const wrap = (value, size) => ((value + size / 2) % size + size) % size - size / 2
    for (let i = 0; i < this.count; i++) {
      const offset = i * 4, speed = this.seeds[offset + 2]
      // A single oblique translation, with two parallax speeds. Trails stay
      // parallel in open space instead of rotating around a central axis.
      const x = wrap(this.seeds[offset] + travel * speed / this.camera.aspect, 3) * halfWidth
      const y = wrap(this.seeds[offset + 1] + travel * speed * .16, 2.8) * halfHeight
      const length = (.004 + rush * .48) * (.45 + speed * .55) * halfHeight
      positions.setXYZ(i, x, y, -depth)
      trails.setXYZ(i * 2, x - length, y - length * .16, -depth)
      trails.setXYZ(i * 2 + 1, x, y, -depth)
    }
    positions.needsUpdate = trails.needsUpdate = true
    this.lineMaterial.opacity = rush * .8
    this.pointMaterial.uniforms.uOpacity.value = rush * (1 - rush * .85) * .85
    this.pointMaterial.uniforms.uPixelRatio.value = this.sizes.pixelRatio ?? 1
    return rush
  }

  hide() { this.root.visible = false }

  destroy() {
    this.root.removeFromParent()
    this.geometry.dispose(); this.lineGeometry.dispose()
    this.lineMaterial.dispose(); this.pointMaterial.dispose()
  }
}
