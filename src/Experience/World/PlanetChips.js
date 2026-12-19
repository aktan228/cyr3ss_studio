import * as THREE from 'three'

// Sample real fracture boundaries, so even the smallest grains originate at
// the cut and recede back into that very same vertex on reverse scroll.
export function createPlanetChips(body, crust, exitFrame, mobile) {
  const { position, fault } = crust.attributes
  const edges = []
  for (let i = 0; i < position.count; i++) if (fault.getX(i) > 0.5) edges.push(i)
  if (!edges.length) return null

  const count = mobile ? 820 : 1640
  const positions = new Float32Array(count * 3)
  const seeds = new Float32Array(count * 4)
  let state = 0x7d2e
  const noise = () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    return state / 4294967296
  }
  const anchor = new THREE.Vector3()
  for (let i = 0; i < count; i++) {
    // A tuft shares its actual point of origin. Scatter the tufts across
    // the entire boundary even when the adaptive draw range is reduced.
    const tuft = Math.floor(i / 6)
    const edge = Math.floor((tuft * .61803398875 % 1) * edges.length)
    anchor.fromBufferAttribute(position, edges[edge])
    anchor.toArray(positions, i * 3)
    seeds[i * 4] = noise()
    seeds[i * 4 + 1] = noise()
    seeds[i * 4 + 2] = noise()
    seeds[i * 4 + 3] = i % 6 === 0 ? 1 : 0
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute('grainSeed', new THREE.BufferAttribute(seeds, 4))
  const progress = { value: 0 }, resolution = { value: 720 }
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uProgress: progress, uResolution: resolution,
      uExitFrame: { value: exitFrame }, uRadius: { value: body.geometry.boundingSphere.radius },
    },
    vertexShader: `
      uniform float uProgress, uResolution, uRadius;
      uniform mat3 uExitFrame;
      attribute vec4 grainSeed;
      varying vec3 vDust;
      void main() {
        vec3 a = transpose(uExitFrame) * position / uRadius;
        float pocket = .5 + .5 * sin(dot(a,vec3(13.,-21.,8.)));
        float start = .149 + distance(a, vec3(-.54, .41, .73)) * .064
          + pocket * .093 + grainSeed.x * .05 + grainSeed.w * (.041 + .031 * pocket);
        float mass = grainSeed.y * (1. - grainSeed.w);
        start += .034 * mass * mass;
        float age = clamp((uProgress - start) / (.27 + .15 * grainSeed.y + .033 * grainSeed.w), 0., 1.);
        if (age <= 0. || age >= 1.) {
          gl_Position = vec4(2.,2.,2.,1.);
          gl_PointSize = 1.;
          vDust = vec3(0.);
          return;
        }
        float travel = mix(age * age * (2.15 - age * 1.15), age * (2. - age), .68 * grainSeed.w);
        travel *= 1. - .39 * mass;
        travel *= mix(1., smoothstep(0., .27, age), mass);
        vec3 dir = vec3(a.xy + (grainSeed.xy - .5) * (.38 + .54 * pocket), a.z * .29 - .23);
        dir.xy += vec2(-a.y, a.x) * (pocket - .5) * .59;
        float angle = age * (grainSeed.z - .5) * (.97 - .52 * mass);
        dir.xy = mat2(cos(angle), sin(angle), -sin(angle), cos(angle)) * dir.xy;
        vec3 p = a + dir * ((.46 + grainSeed.z * 2.96) * travel + .23 * age);
        p.z += (grainSeed.y - .5) * travel * 1.26;
        float eddy = sin(age * 5.4 + grainSeed.x * 6.28) * age * age;
        p.xy += vec2(-dir.y, dir.x) * (grainSeed.w * (.27 * age * age + .26 * eddy)
          + (1. - mass) * .065 * eddy);
        vec4 view = modelViewMatrix * vec4((uExitFrame * p) * uRadius, 1.);
        float visibility = smoothstep(0., .10, age) * (1. - smoothstep(.38 + .12 * grainSeed.w, 1., age));
        float size = mix(.0026 + mass * mass * .011, .034 + (.14 + .13 * grainSeed.z) * age, grainSeed.w);
        float scale = uResolution * projectionMatrix[1][1] * uRadius / max(-view.z, 1.);
        gl_PointSize = clamp(scale * size, 1., 64.);
        gl_Position = projectionMatrix * view;
        float key = clamp(.55 + .35 * dot(a, vec3(.54,.76,.35)), .2, 1.);
        vDust = vec3(visibility * (.47 + .66 * key) * smoothstep(.55, 2., -view.z), grainSeed.w, grainSeed.z);
      }
    `,
    fragmentShader: `
      varying vec3 vDust;
      void main() {
        vec2 p = gl_PointCoord * 2. - 1.;
        float r = dot(p, p);
        float plume = exp(-r * (3.6 + 1.8 * vDust.z)) * (1. - smoothstep(.65,1.,r));
        float alpha = mix(.75 * (1. - smoothstep(.09, 1., r)), (.022 + .026 * vDust.z) * plume, vDust.y);
        vec3 color = mix(vec3(.06, .19, .39), vec3(.58, .83, 1.), vDust.z);
        gl_FragColor = vec4(color, alpha * vDust.x);
      }
    `,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  })
  const mesh = new THREE.Points(geometry, material)
  mesh.name = 'Silicate dust at fracture edges'
  mesh.frustumCulled = false
  mesh.visible = false
  body.add(mesh)
  return { mesh, progress, resolution }
}
