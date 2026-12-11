import * as THREE from 'three'

const discVertex = /* glsl */`
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`

const discFragment = /* glsl */`
uniform float uTime, uMotion, uStir, uBuild;
varying vec2 vUv;
void main() {
  vec2 p = vUv * 2. - 1.;
  float r = length(p);
  float edgeFade = 1. - smoothstep(.68, 1., r);
  float t = uTime * uMotion;

  float ring = exp(-pow((r - .735) / .036, 2.)) * .20;
  float sheen = .86 + .14 * sin(atan(p.y, p.x) * 2. - t * .45);

  float rings = ring * sheen;
  float glow = rings * edgeFade * (1. + uStir * .28);
  float alpha = glow * uBuild * .42;
  if (alpha < .001) discard;

  vec3 color = mix(vec3(.14, .42, .92), vec3(.44, .90, 1.25), clamp(rings * 2.8, 0., 1.));
  gl_FragColor = vec4(color, alpha);
}`

const mistVertex = /* glsl */`
varying vec2 vUv;
varying vec3 vNormal, vView;
void main() {
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(position, 1.);
  vNormal = normalize(normalMatrix * normal);
  vView = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}`

const mistFragment = /* glsl */`
uniform float uTime, uMotion, uStir, uBuild;
varying vec2 vUv;
varying vec3 vNormal, vView;
void main() {
  float viewFade = pow(abs(dot(normalize(vNormal), normalize(vView))), 1.65);
  float vFade = smoothstep(0., .14, vUv.y) * pow(1. - smoothstep(.08, 1., vUv.y), 2.2);
  float pulse = .92 + .08 * sin(uTime * .7 * uMotion + vUv.y * 4.);
  float alpha = viewFade * vFade * pulse * uBuild * (.04 + uStir * .02);
  if (alpha < .001) discard;
  gl_FragColor = vec4(.18, .56, 1.12, alpha);
}`

// Igloo-inspired soft luminous projection floor at the bottom of the hologram.
export default class InstagramContainerRings {
  constructor(parent, shared) {
    this.shared = shared
    this.group = new THREE.Group()
    this.group.name = 'Instagram_Projection_Floor'
    parent.add(this.group)

    this.uniforms = {
      uTime: shared.uTime,
      uMotion: shared.uMotion,
      uStir: shared.uStir,
      uBuild: { value: 0 },
    }

    const additive = {
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: this.uniforms,
    }

    this.discGeometry = new THREE.PlaneGeometry(5.6, 5.6)
    this.discMaterial = new THREE.ShaderMaterial({
      ...additive,
      vertexShader: discVertex,
      fragmentShader: discFragment,
    })
    this.disc = new THREE.Mesh(this.discGeometry, this.discMaterial)
    this.disc.name = 'Instagram_Projection_Disc'
    this.disc.rotation.x = -Math.PI / 2
    this.disc.position.y = -2.02
    this.disc.frustumCulled = false
    this.group.add(this.disc)

    this.topDisc = new THREE.Mesh(this.discGeometry, this.discMaterial)
    this.topDisc.name = 'Instagram_Projection_Top_Disc'
    this.topDisc.rotation.x = -Math.PI / 2
    this.topDisc.position.y = 2.02
    this.topDisc.frustumCulled = false
    this.group.add(this.topDisc)

    this.mistGeometry = new THREE.CylinderGeometry(2.05, 1.55, 1.4, 64, 1, true)
    this.mistMaterial = new THREE.ShaderMaterial({
      ...additive,
      vertexShader: mistVertex,
      fragmentShader: mistFragment,
    })
    this.mist = new THREE.Mesh(this.mistGeometry, this.mistMaterial)
    this.mist.name = 'Instagram_Projection_Mist'
    this.mist.position.y = -1.32
    this.mist.frustumCulled = false
    this.group.add(this.mist)

    this.update(0)
  }

  update(progress) {
    const build = THREE.MathUtils.smoothstep(progress, .02, .65)
    this.uniforms.uBuild.value = build
    this.group.visible = build > .001
    this.disc.scale.setScalar(.35 + .65 * build)
    this.topDisc.scale.setScalar(.35 + .65 * build)
    this.mist.scale.set(.35 + .65 * build, .4 + .6 * build, .35 + .65 * build)
  }

  destroy() {
    this.group.removeFromParent()
    this.discGeometry.dispose()
    this.discMaterial.dispose()
    this.mistGeometry.dispose()
    this.mistMaterial.dispose()
  }
}
