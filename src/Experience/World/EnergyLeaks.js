import * as THREE from 'three'

// Soft intermittent energy beams, restricted to the selected rear openings.
export default class EnergyLeaks {
  constructor(normals) {
    this.group = new THREE.Group()
    this.group.name = 'Rear_Energy_Beams'
    this.time = 0
    this.materials = []
    this.emitters = normals.map((normal, index) => {
      const group = new THREE.Group()
      group.position.copy(normal).multiplyScalar(1.48)
      group.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0), normal)
      const material = new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uReveal: { value: 0 }, uSeed: { value: index * 2.71 } },
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        vertexShader: `
          uniform float uTime;
          uniform float uSeed;
          varying vec2 vUv;
          void main() {
            vUv = uv;
            vec3 p = position;
            float reach = uv.y * uv.y;
            p.x += sin(uv.y * 9.0 - uTime * 1.5 + uSeed) * 0.035 * reach;
            p.z += cos(uv.y * 7.0 - uTime * 1.2 + uSeed) * 0.035 * reach;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform float uReveal;
          uniform float uSeed;
          varying vec2 vUv;
          void main() {
            float twist = sin(vUv.x * 18.84956 + vUv.y * 12.0 - uTime * 2.0 + uSeed);
            float threads = pow(0.5 + 0.5 * twist, 4.0);
            float mist = 0.5 + 0.5 * sin(vUv.x * 31.41593 - vUv.y * 21.0 + uTime * 1.3 + uSeed);
            float fade = smoothstep(0.0, 0.10, vUv.y) * pow(1.0 - vUv.y, 1.6);
            float strength = (threads * 0.60 + mist * 0.10) * fade * uReveal;
            vec3 color = mix(vec3(0.015, 0.22, 0.85), vec3(0.30, 0.75, 1.1), threads);
            gl_FragColor = vec4(color, strength);
          }
        `,
      })
      const glow = new THREE.MeshBasicMaterial({ color: 0x5bcaff, transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false })
      this.materials.push(material, glow)
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.085, 0.58, 16, 20, true), material)
      beam.position.y = 0.29
      const source = new THREE.Mesh(new THREE.SphereGeometry(0.055,12,8), glow)
      source.position.y = 0.035
      group.add(beam,source)
      this.group.add(group)
      return { group, material, glow, period: index === 0 ? 10 : 14, delay: index === 0 ? 4.5 : 8 }
    })
  }

  update(delta, reducedMotion, reveal) {
    if (!reducedMotion) this.time += Math.min(delta,64) / 1000
    this.group.visible = reveal > 0.001
    this.emitters.forEach(emitter => {
      const phase = ((this.time - emitter.delay) % emitter.period + emitter.period) % emitter.period
      const strength = reducedMotion ? 0 : THREE.MathUtils.smoothstep(phase,0,0.45)
        * (1 - THREE.MathUtils.smoothstep(phase,1.0,2.0))
      emitter.material.uniforms.uTime.value = this.time
      emitter.material.uniforms.uReveal.value = strength * reveal * 0.75
      emitter.glow.opacity = strength * reveal * 0.25
      emitter.group.visible = strength > 0.001 && reveal > 0.001
    })
  }

  disposeMaterials() { this.materials.forEach(material => material.dispose()) }
}
