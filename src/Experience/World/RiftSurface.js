import * as THREE from 'three'
import { buildPlates, createLift } from './RiftPlates.js'

export function createRift(body, home, canvas) {
  const frame = body.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(home)
  const { geometry, centers } = buildPlates(body.geometry, frame)
  const lift = createLift(centers, canvas)
  const radius = body.geometry.boundingSphere.radius
  const strength = { value: 1 }
  const pressure = { value: 0 }
  const transition = { value: 0 }
  const radiance = { value: 1 }
  // Sweep outwards from the main seam. The same view ray on both meshes
  // gives a common boundary even where a plate stands above the surface.
  const worldRadius = { value: radius * body.matrixWorld.getMaxScaleOnAxis() }
  function blendCrust(target, incoming) {
    const compile = target.onBeforeCompile
    const key = target.customProgramCacheKey()
    target.customProgramCacheKey = () => key + '-rift-' + incoming
    target.onBeforeCompile = shader => {
      compile.call(target, shader)
      shader.uniforms.uHandoff = transition
      shader.uniforms.uPlanetRadius = worldRadius
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uHandoff, uPlanetRadius;')
        .replace('#include <clipping_planes_fragment>', `
          #include <clipping_planes_fragment>
          vec3 origin = viewMatrix[3].xyz;
          vec2 q = (vViewPosition.xy * origin.z / vViewPosition.z - origin.xy) / uPlanetRadius;
          float seam = abs(q.y + .36 * q.x - .29 + .03 * sin(18. * q.x));
          float coverage = clamp((seam + .03) / 1.85, .001, .999);
          if (coverage ${incoming ? '>=' : '<'} uHandoff) discard;
        `)
    }
  }
  const material = body.material.clone()
  material.side = THREE.DoubleSide
  material.customProgramCacheKey = () => 'home-baked-rock-plates'
  material.onBeforeCompile = shader => {
    body.material.onBeforeCompile(shader)
    shader.uniforms.uMotion = { value: lift.texture }
    shader.uniforms.uLift = strength
    shader.uniforms.uPressure = pressure
    shader.uniforms.uRadius = { value: radius }
    shader.uniforms.uFrame = { value: new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(frame)) }
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `
      #include <common>
      uniform sampler2D uMotion;
      uniform mat3 uFrame;
      uniform float uLift, uRadius, uPressure;
      attribute float plateId, layer;
      varying vec3 vWall;
    `).replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vec4 motion = texelFetch(uMotion, ivec2(int(plateId), 0), 0);
      float spread = smoothstep(.19, .95, uPressure + .18 * sin(plateId * 5.1));
      float lift = (motion.w + (1. - motion.w) * spread * (.26 + .15 * sin(plateId * 1.7))) * uLift;
      vec3 pivot = uFrame * motion.xyz * uRadius;
      vec3 local = position - pivot;
      float pitch = lift * (.29 + .16 * sin(plateId * 3.7));
      vec3 axis = uFrame * normalize(cross(motion.xyz,vec3(0.,1.,.15)));
      transformed = pivot + local * cos(pitch) + cross(axis,local) * sin(pitch)
        + axis * dot(axis,local) * (1. - cos(pitch)) + pivot * lift * .195 - local * lift * .15
        + pivot * smoothstep(.20, .95, uPressure) * .12;
      transformed -= position * max(0.,layer - 1.) * .045;
      vWall = vec3(layer, lift + smoothstep(.18, .95, uPressure) * .55, uPressure);
    `)
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `
      #include <common>
      varying vec3 vWall;
    `).replace('#include <opaque_fragment>', `
      if (vWall.x > .5) {
        float depth = max(0., vWall.x - 1.);
        float openDim = 1. - .36 * smoothstep(.10, .55, vWall.z);
        outgoingLight = diffuseColor.rgb * .32 * (1. - depth)
          + vec3(.22, .92, 2.15) * smoothstep(0., 1., depth) * clamp(vWall.y, 0., 1.45) * openDim;
      }
      #include <opaque_fragment>
    `)
  }
  blendCrust(material, false)
  const shell = new THREE.Mesh(geometry, material)
  shell.name = 'Interactive crust'
  body.add(shell)
  // Unit sphere in the same reference frame as the lift field.
  const core = new THREE.ShaderMaterial({
    uniforms: { uRadiance: radiance },
    vertexShader: `
      varying vec3 vView, vCoreNormal;
      void main() {
        vCoreNormal = normalMatrix * normal;
        vec4 view = modelViewMatrix * vec4(position, 1.);
        vView = -view.xyz;
        gl_Position = projectionMatrix * view;
      }
    `,
    fragmentShader: `
      uniform float uRadiance;
      varying vec3 vView, vCoreNormal;
      void main() {
        float face = clamp(dot(normalize(vCoreNormal), normalize(vView)), 0., 1.);
        float falloff = smoothstep(0., .85, face);
        vec3 rim = vec3(.04, .34, 1.10);
        vec3 light = mix(rim, vec3(.34, 1.05, 2.0), falloff);
        gl_FragColor = vec4(light * uRadiance, 1.);
      }
    `,
  })
  const mantle = new THREE.Mesh(new THREE.SphereGeometry(.958, 64, 40), core)
  mantle.quaternion.copy(frame)
  mantle.scale.setScalar(radius)
  body.add(mantle)
  return {
    bindFragments(materials) {
      for (const m of materials) blendCrust(m, true)
    },
    setProgress(p) {
      const smooth = THREE.MathUtils.smootherstep
      pressure.value = smooth(p, 0, .38)
      transition.value = smooth(p, .22, .42)
      strength.value = 1 + .45 * smooth(p, .14, .42)
      shell.visible = transition.value < 1
      const fade = smooth(p, .55, .82)
      mantle.visible = fade < 1
      mantle.scale.setScalar(radius * (1 + .035 * smooth(p, .10, .43) - .48 * smooth(p, .45, .72)) * (1 - fade))
      radiance.value = (1 + .02 * smooth(p, .06, .34) - .48 * smooth(p, .38, .66)) * (1 - fade)
      return transition.value > 0
    },
    update(dt, camera) {
      lift.update(dt, camera, mantle)
    },
    dispose() { lift.dispose() },
  }
}
