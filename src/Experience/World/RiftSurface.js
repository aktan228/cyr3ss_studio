import * as THREE from 'three'
import { buildPlates, createLift } from './RiftPlates.js'

// The exterior is a permanent union of three rigid solids and many smaller
// pieces. This shader applies only to the small pieces. The same rest-space
// coordinates are used by the stone, the engraving and the pressure front.
function applyPlateMotion(material, uniforms) {
  const compile = material.onBeforeCompile
  const key = material.customProgramCacheKey()
  material.customProgramCacheKey = () => key + '-mineral-plates-v2'
  material.onBeforeCompile = shader => {
    compile.call(material, shader)
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `
      #include <common>
      uniform sampler2D uMotion;
      uniform mat3 uHomeFrame, uExitFrame;
      uniform float uRadius, uPressure;
      attribute float plateId, layer, mass;
      varying vec2 vWall;
      varying vec3 vVolume;
      vec3 tilt(vec3 p, vec3 axis, float angle) {
        float c = cos(angle), s = sin(angle);
        return p * c + cross(axis, p) * s + axis * dot(axis, p) * (1. - c);
      }
    `).replace('#include <beginnormal_vertex>', `
      #include <beginnormal_vertex>
      vec4 motion = texelFetch(uMotion, ivec2(int(plateId), 0), 0);
      float phase = sin(plateId * 17.93 + 3.72 * cos(plateId * 4.55));
      float reach = distance(motion.xyz, vec3(-.54, .41, .73));
      float release = .303 + .053 * mass + .016 * reach + .03 * phase;
      float age = clamp((uPressure - release) / (.54 - release), 0., 1.);
      float speed = (1. - .59 * mass) * (1. + .19 * phase);
      float travel = age * age * (1.95 - .95 * age);
      float peel = smoothstep(release - .085, release, uPressure) * (1. - age);
      float pitch = phase * (travel * speed * 4.7 + .045 * motion.w + .048 * peel * (1. - mass));
      vec3 axis = uHomeFrame * normalize(cross(motion.xyz, vec3(phase * .54, 1., .34)));
      objectNormal = tilt(objectNormal, axis, pitch);
    `).replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vec3 normalDir = uHomeFrame * motion.xyz;
      vec3 pivot = normalDir * uRadius;
      float pressure = smoothstep(.08 + reach * .068, .37 + .03 * phase, uPressure);
      float lift = .017 * motion.w * (1. - pressure) + pressure * (.024 + .018 * phase);
      vec3 edge = transpose(uExitFrame) * normalDir;
      // Fan out parallel to the lens, never straight at its near plane.
      vec2 lateral = normalize(edge.xy + .21 * vec2(phase, cos(plateId * 23.7)));
      vec3 throwDir = uExitFrame * vec3(lateral * (3.1 + .89 * phase), edge.z * .37 - .52);
      vec3 local = position - pivot;
      if (layer > 1.5) {
        float vein = sin(dot(position, vec3(33., 45., 23.)));
        float relief = .032 + .041 * mass + .017 * vein + .012 * cos(69. * position.x);
        local = local * (.47 + .24 * phase + .13 * vein) - normalDir * uRadius * relief;
      }
      vVolume = local + pivot;
      float taper = (1. - smoothstep(.18, 1., age)) * (1. - lift * .34);
      transformed = pivot * (1. + lift) + tilt(local, axis, pitch) * taper + throwDir * (uRadius * speed * travel);
      vWall = vec2(layer, .20 * motion.w + pressure * (1. - age) * (.75 + .25 * phase));
    `)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vWall;\nvarying vec3 vVolume;')
      .replace('#include <opaque_fragment>', `
        if (vWall.x > .5) {
          float depth = max(0., vWall.x - 1.);
          vec3 facet = normalize(cross(dFdx(-vViewPosition), dFdy(-vViewPosition)));
          float key = max(0., dot(facet, vec3(.54, .73, .42)));
          float rim = pow(1. - clamp(dot(facet, normalize(vViewPosition)), 0., 1.), 2.);
          #ifdef CRUST_BASALT
            float inclusions = rockNoise(vVolume * 53.);
            float granite = rockNoise(vVolume * 194.);
          #else
            float inclusions = .38, granite = .41;
          #endif
          float density = smoothstep(.28, 1.63, inclusions + granite);
          float stone = (.009 + .068 * key + rim * .036) * (.1 + 1.27 * density);
          float shelter = smoothstep(.04, .68, depth) * (1. - .64 * density);
          stone *= 1. - .63 * shelter;
          float reflected = vWall.y * depth * (.25 + .75 * density) * (1. - .65 * key);
          reflected *= .94 + .69 * rim + .32 * (1. - density);
          reflected += shelter * vWall.y * (.44 + .68 * granite);
          outgoingLight = vec3(.56, .72, .95) * stone + vec3(.016, .061, .14) * reflected
            + vec3(.07, .29, .64) * depth * vWall.y * smoothstep(.59, .87, inclusions) * granite;
        }
        #include <opaque_fragment>
      `)
  }
}

// A smoke-filled cavity is only visible through open seams. Its optical
// thickness tends to zero at the limb, so there is no second solid sphere.
function createMantle(pressure, radiance, field) {
  const material = new THREE.ShaderMaterial({
    uniforms: { uPressure: pressure, uRadiance: radiance, uMinerals: { value: field } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      varying vec3 vView, vCoreNormal, vSeed;
      void main() {
        vSeed = position;
        vCoreNormal = normalMatrix * normal;
        vec4 view = modelViewMatrix * vec4(position, 1.);
        vView = -view.xyz;
        gl_Position = projectionMatrix * view;
      }
    `,
    fragmentShader: `
      uniform float uPressure, uRadiance;
      uniform highp sampler3D uMinerals;
      varying vec3 vView, vCoreNormal, vSeed;
      void main() {
        vec3 p = vSeed * (.177 - .08 * uPressure);
        float smoke = texture(uMinerals, p).r;
        float grain = texture(uMinerals, p * 3.7 + smoke * .017).r;
        float face = clamp(dot(normalize(vCoreNormal), normalize(vView)), 0., 1.);
        float column = face * face * face;
        float depth = column * smoothstep(.22, 1.14, smoke + .52 * grain);
        float core = smoothstep(.46, .99, depth) * (.31 + .69 * grain);
        gl_FragColor = vec4(vec3(.06, .22, .49) * depth + vec3(.18, .39, .72) * core, uRadiance);
      }
    `,
  })
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(.94, 40, 24), material)
  mesh.name = 'Fault smoke'
  return mesh
}

export function createRift(body, home, canvas, remainder, field) {
  const frame = body.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(home)
  const { geometry, centers } = buildPlates(remainder?.geometry || body.geometry, frame, Boolean(remainder))
  const lift = createLift(centers, canvas)
  const radius = body.geometry.boundingSphere.radius
  const pressure = { value: 0 }, radiance = { value: 0 }
  const homeFrame = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(frame))
  const exitFrame = homeFrame.clone()
  const material = remainder?.material || body.material.clone()
  material.side = THREE.FrontSide
  applyPlateMotion(material, {
    uMotion: { value: lift.texture }, uRadius: { value: radius }, uPressure: pressure,
    uHomeFrame: { value: homeFrame }, uExitFrame: { value: exitFrame },
  })
  const shell = remainder || new THREE.Mesh(geometry, material)
  if (remainder) {
    remainder.geometry.dispose()
    remainder.geometry = geometry
  }
  shell.name = 'Detachable basalt plates'
  shell.frustumCulled = false
  const mantle = createMantle(pressure, radiance, field)
  mantle.quaternion.copy(frame)
  mantle.scale.setScalar(radius)
  body.add(shell, mantle)
  return {
    motionTexture: lift.texture,
    touch: lift.touchPoint,
    exitFrame,
    setProgress(p) {
      const smooth = THREE.MathUtils.smootherstep
      pressure.value = p
      shell.visible = p < .54
      geometry.setDrawRange(0, p > .24 ? geometry.index.count : geometry.userData.crustIndices)
      mantle.visible = p > .12 && p < .70
      const size = radius * (1 - .49 * smooth(p, .39, .75))
      mantle.scale.set(size, size * (1 - .38 * smooth(p, .22, .59)), size)
      radiance.value = smooth(p, .12, .41) * (1 - smooth(p, .393, .70)) * .67
      return p > .12
    },
    update(dt, camera) { lift.update(dt, camera, mantle) },
    dispose() { lift.dispose() },
  }
}
