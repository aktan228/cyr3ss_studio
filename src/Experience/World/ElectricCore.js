import * as THREE from 'three'

// Plasma stays inside the shell; lifting the plates exposes the same 3D core.
export default class ElectricCore {
  constructor() {
    this.group = new THREE.Group()
    this.group.name = 'Electric_Plasma_Core'
    this.reveal = 0
    this.elapsed = 0
    this.material = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uReveal: { value: 0 } },
      vertexShader: `
        varying vec3 vLocal;
        varying vec3 vNormal;
        varying vec3 vView;
        void main() {
          vLocal = normalize(position);
          vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vView = -viewPosition.xyz;
          gl_Position = projectionMatrix * viewPosition;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uReveal;
        varying vec3 vLocal;
        varying vec3 vNormal;
        varying vec3 vView;
        float hash(vec3 p) {
          p = fract(p * 0.3183099 + vec3(0.13, 0.27, 0.41));
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }
        float noise(vec3 p) {
          vec3 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(hash(i), hash(i+vec3(1,0,0)), f.x),
                         mix(hash(i+vec3(0,1,0)), hash(i+vec3(1,1,0)), f.x), f.y),
                     mix(mix(hash(i+vec3(0,0,1)), hash(i+vec3(1,0,1)), f.x),
                         mix(hash(i+vec3(0,1,1)), hash(i+vec3(1,1,1)), f.x), f.y), f.z);
        }
        void main() {
          vec3 p = vLocal * 7.0;
          vec3 drift = vec3(uTime * 0.16, -uTime * 0.11, uTime * 0.08);
          float field = noise(p + drift) * 0.66 + noise(p * 2.3 - drift) * 0.25
                      + noise(p * 5.1 + drift) * 0.09;
          float distanceToArc = abs(field - 0.50);
          float filament = 1.0 - smoothstep(0.004, 0.024, distanceToArc);
          float glow = exp(-distanceToArc * 30.0);
          float clouds = noise(p * 0.65 - drift);
          float rim = pow(1.0 - abs(dot(normalize(vNormal), normalize(vView))), 2.0);
          float pulse = 0.90 + 0.10 * sin(uTime * 1.4);
          vec3 color = vec3(0.002, 0.018, 0.07)
                     + vec3(0.008, 0.10, 0.40) * clouds
                     + vec3(0.015, 0.23, 0.85) * glow * pulse
                     + vec3(0.40, 0.85, 1.25) * filament * pulse
                     + vec3(0.015, 0.12, 0.40) * rim;
          gl_FragColor = vec4(color * uReveal, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    })
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1.425, 64, 48), this.material)
    this.group.add(this.mesh)
    this.arcs = []
    // Seeded paths retain their shape instead of jumping randomly every frame.
    let seed = 73
    const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 }
    for (let i = 0; i < 18; i++) {
      const start = new THREE.Vector3(random() * 2 - 1, random() * 2 - 1, random() * 2 - 1).normalize()
      const tangent = new THREE.Vector3(random() * 2 - 1, random() * 2 - 1, random() * 2 - 1)
      tangent.addScaledVector(start, -tangent.dot(start)).normalize()
      const side = new THREE.Vector3().crossVectors(start, tangent).normalize()
      const length = 0.65 + random() * 1.1
      const points = []
      for (let j = 0; j <= 32; j++) {
        const angle = j / 32 * length
        const jag = (random() - 0.5) * 0.045 * Math.sin(j / 32 * Math.PI)
        points.push(start.clone().multiplyScalar(Math.cos(angle))
          .addScaledVector(tangent, Math.sin(angle)).addScaledVector(side, jag).normalize().multiplyScalar(1.448))
      }
      const path = new THREE.Curve()
      path.getPoint = (t, target = new THREE.Vector3()) => {
        const index = Math.min(t * 32, 31.999999)
        const segment = Math.floor(index)
        return target.copy(points[segment]).lerp(points[segment + 1], index - segment)
      }
      const material = new THREE.MeshBasicMaterial({ color: 0x8cddff, transparent: true,
        opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })
      const arc = new THREE.Mesh(new THREE.TubeGeometry(path, 96, 0.0035, 4, false), material)
      arc.userData.phase = random() * Math.PI * 2
      this.arcs.push(arc)
      this.group.add(arc)
    }
  }

  setReveal(value) {
    this.reveal = value
    this.material.uniforms.uReveal.value = value
    this.group.visible = value > 0.001
  }

  update(delta, reducedMotion) {
    if (!reducedMotion) this.elapsed += Math.min(delta, 64) / 1000
    this.material.uniforms.uTime.value = this.elapsed
    for (const arc of this.arcs) {
      const pulse = reducedMotion ? 0.55 : 0.25 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(this.elapsed * 1.7 + arc.userData.phase), 3)
      arc.material.opacity = pulse * this.reveal
    }
  }

  disposeMaterials() {
    this.material.dispose()
    this.arcs.forEach(arc => arc.material.dispose())
  }
}
