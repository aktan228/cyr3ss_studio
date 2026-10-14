import * as THREE from 'three'

// An unnamed artistic neighbouring galaxy, distant and cropped by the HOME frame.
export default class DistantGalaxy {
  constructor(experience, reveal) {
    this.experience = experience
    this.reveal = reveal
    this.motionPreference = matchMedia('(prefers-reduced-motion: reduce)')
    this.rotationSpeed = 0.03
    this.geometry = new THREE.PlaneGeometry(54, 44)
    this.material = new THREE.ShaderMaterial({
      uniforms: { uReveal: reveal },
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
      `,
      fragmentShader: `
        uniform float uReveal;
        varying vec2 vUv;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
        void main() {
          vec2 p = (vUv - 0.5) * 2.0;
          p.y *= 1.3;
          float r = length(p);
          float angle = atan(p.y, p.x);
          float spiral = pow(0.5 + 0.5 * cos(angle * 2.0 - log(r + 0.04) * 5.0), 3.0);
          float fade = 1.0 - smoothstep(0.45, 0.98, r);
          float grain = hash(floor(vUv * 1100.0));
          float core = exp(-r * r * 65.0);
          float arms = spiral * exp(-r * 2.1) * smoothstep(0.08, 0.22, r);
          float dust = exp(-r * r * 5.0) * 0.12;
          float light = (core * 1.20 + arms * 0.42 + dust) * mix(0.55, 1.0, grain);
          float stars = pow(grain, 65.0) * arms * 0.7;
          vec3 color = mix(vec3(0.12, 0.23, 0.39), vec3(0.85, 0.78, 0.63), core);
          gl_FragColor = vec4(color * (1.0 + stars), (light + stars) * fade * uReveal * 0.80);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    })
    this.mesh = new THREE.Mesh(this.geometry, this.material)
    this.mesh.name = 'Distant_Neighbour_Galaxy'
    this.mesh.rotation.z = -0.4
    this.mesh.rotation.y = Math.PI
    this.mesh.renderOrder = -105
    experience.scene.add(this.mesh)
    this.update()
  }

  update() {
    const { width, height } = this.experience.sizes
    // The small galaxy now occupies M81's previous opposite-side position.
    this.mesh.position.set(width / height < 1 ? 4 : -8, -18, 105)
    if (!document.hidden && !this.motionPreference.matches && this.reveal.value > 0) {
      const dt = Math.min(this.experience.time.delta, 100) / 1000
      this.mesh.rotation.z = (this.mesh.rotation.z + this.rotationSpeed * dt) % (Math.PI * 2)
    }
  }

  dispose() {
    this.mesh.removeFromParent()
    this.geometry.dispose()
    this.material.dispose()
  }
}
