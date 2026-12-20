import * as THREE from 'three'

export const FIELD_RADIUS = 1.9
export const FIELD_HALF_HEIGHT = 1.915

const arcVertex = /* glsl */`
varying vec2 vArc;
void main() {
  vArc = vec2(length(position.xy), atan(position.y, position.x) / 2.89);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`

const arcFragment = /* glsl */`
uniform float uBuild, uStir, uTime, uMotion, uPace, uTurnLight;
varying vec2 vArc;
void main() {
  float d = abs(vArc.x - 1.9);
  // Scale the sub-pixel line to its screen footprint even edge-on.
  float width = clamp(fwidth(vArc.x), .003, .12);
  float line = 1. - smoothstep(.04, 1.14, d / width);
  float glow = 1. - smoothstep(.0, .09, d);
  float start = smoothstep(.0, .15, vArc.y);
  float end = 1. - smoothstep(uBuild - .17, uBuild, vArc.y);
  float clock = uTime * uMotion * uPace;
  float glint = .5 + .5 * sin(vArc.y * 6.28 - clock * .39);
  float wake = .5 + .5 * sin(12.56 * vArc.y - clock * 1.4 - 1.9 * uTurnLight);
  float sweep = 1. - smoothstep(.018, .19, abs(vArc.y - .5 - .31 * uTurnLight * sign(uPace)));
  float strength = uBuild * start * end * (.13 + .245 * glint + uStir * (.065 + .18 * wake + .17 * sweep));
  float head = 1. - smoothstep(.012, .16, abs(vArc.y - uBuild + .075));
  float ignition = head * sin(uBuild * 3.14159265) * start * end;
  float alpha = (line * .68 + glow * glow * .14) * strength
    + ignition * (.28 * line + .085 * glow);
  if (alpha < .001) discard;
  gl_FragColor = vec4(.22, .54, .91, alpha);
}`

// Four arcs share a single narrow ribbon. There are no full-size glow planes.
export default class InstagramContainerRings {
  constructor(parent, shared) {
    this.group = new THREE.Group()
    this.group.name = 'Instagram_Orbital_Arcs'
    parent.add(this.group)
    this.geometry = new THREE.RingGeometry(FIELD_RADIUS - .13, FIELD_RADIUS + .13, 128, 1, 0, 2.89)
    this.levels = [-1, 1].map(direction => {
      const group = new THREE.Group()
      group.position.y = direction * FIELD_HALF_HEIGHT
      this.group.add(group)
      const material = new THREE.ShaderMaterial({
        uniforms: { ...shared, uTurnLight: shared.uTurnLight ?? { value: 0 }, uPace: { value: direction < 0 ? .79 : -1.12 }, uStir: shared.uStir ?? { value: 0 }, uBuild: { value: 0 } },
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide, forceSinglePass: true,
        vertexShader: arcVertex, fragmentShader: arcFragment,
      })
      for (const rotation of [0, Math.PI]) {
        const arc = new THREE.Mesh(this.geometry, material)
        arc.rotation.set(-Math.PI / 2, 0, rotation)
        group.add(arc)
      }
      return { group, material, direction }
    })
    this.update(0)
  }

  update(progress) {
    for (const { group, material, direction } of this.levels) {
      const uniforms = material.uniforms
      const build = direction < 0 ? THREE.MathUtils.smootherstep(progress, .02, .69)
        : THREE.MathUtils.smootherstep(progress, .29, 1)
      uniforms.uBuild.value = build
      group.visible = build > .001
      group.rotation.y = direction * (.53 + .7 * build + .11 * uniforms.uStir.value + .072 * uniforms.uTime.value * uniforms.uMotion.value)
      group.scale.setScalar(.64 + .36 * build)
    }
  }

  destroy() {
    this.group.removeFromParent()
    this.geometry.dispose()
    for (const { material } of this.levels) material.dispose()
  }
}
