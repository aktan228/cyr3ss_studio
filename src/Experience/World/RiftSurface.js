import * as THREE from 'three'
import { buildPlates, createLift, createPlateCenters } from './RiftPlates.js'
import { applyFractureMotion } from './FractureMotion.js'
import { applyPlanetFissure } from './PlanetFissure.js'
import { rockNoiseGLSL } from './RockSurface.js'

// Volumetric Fault smoke cavity filling deep cracks during HOME and early opening.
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

// Recessed inner mineral core matching the bright asteroid interior rock so
// hovering over any plate (including Remainder zones between the 3 chunks)
// always reveals bright mineral asteroid substance underneath.
function createInnerCore(radius, opacity, glow) {
  const material = new THREE.ShaderMaterial({
    uniforms: { uOpacity: opacity, uGlow: glow },
    transparent: true,
    depthWrite: true,
    vertexShader: `
      varying vec3 vPos, vNormalView, vViewDir;
      void main() {
        vPos = position;
        vNormalView = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.);
        vViewDir = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uOpacity, uGlow;
      varying vec3 vPos, vNormalView, vViewDir;
      ${rockNoiseGLSL}
      void main() {
        if (uOpacity < 0.01) discard;
        float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        if (noise >= uOpacity) discard;
        float mineral = rockNoise(vPos * 16.0);
        float grit = rockNoise(vPos * 110.0);
        float hotVeins = 1.0 - smoothstep(0.025, 0.13, abs(rockNoise(vPos * 38.0) - 0.5));
        float heatPockets = smoothstep(0.38, 0.72, rockNoise(vPos * 12.0));
        float facing = 0.45 + 0.55 * clamp(dot(vNormalView, vViewDir), 0.0, 1.0);
        vec3 rock = vec3(0.42, 0.46, 0.52) * (0.68 + mineral * 0.42 + grit * 0.16);
        vec3 blueHeat = vec3(0.24, 0.62, 1.15) * (0.22 + hotVeins * (0.45 + heatPockets * 0.95));
        vec3 color = (rock * 0.65 + blueHeat * (0.55 + uGlow * 0.75)) * facing;
        gl_FragColor = vec4(color, 1.0);
      }
    `,
  })
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.905, 48, 32), material)
  mesh.name = 'Inner mineral core'
  return mesh
}

// Assign each plate in a geometry rigidly to the nearest of the 3 future
// asteroids (0, 1, 2) so no plate ever tears across two chunks.
function attachPlatesToNearestShard(geometry, centers, frame, outerGeometry) {
  const fCenters = outerGeometry.getAttribute('fractureCenter')
  const fAxes = outerGeometry.getAttribute('fractureAxis')
  const fParams = outerGeometry.getAttribute('fractureParams')
  const shards = []
  for (let i = 0; i < fParams.count && shards.filter(Boolean).length < 3; i++) {
    const id = Math.round(fParams.getZ(i))
    if (shards[id]) continue
    shards[id] = {
      id,
      center: new THREE.Vector3().fromBufferAttribute(fCenters, i),
      axis: new THREE.Vector3().fromBufferAttribute(fAxes, i),
    }
  }
  const plateToShard = centers.map(site => {
    const pos = site.clone().applyQuaternion(frame)
    let best = shards[0], bestDist = Infinity
    for (const s of shards) {
      if (!s) continue
      const d = pos.distanceToSquared(s.center)
      if (d < bestDist) { bestDist = d; best = s }
    }
    return best
  })
  const plateId = geometry.getAttribute('plateId')
  const count = plateId.count
  const outCenter = new Float32Array(count * 3)
  const outAxis = new Float32Array(count * 3)
  const outParams = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    const s = plateToShard[Math.round(plateId.getX(i))]
    outCenter[i * 3] = s.center.x
    outCenter[i * 3 + 1] = s.center.y
    outCenter[i * 3 + 2] = s.center.z
    outAxis[i * 3] = s.axis.x
    outAxis[i * 3 + 1] = s.axis.y
    outAxis[i * 3 + 2] = s.axis.z
    outParams[i * 3 + 2] = s.id
  }
  geometry.setAttribute('fractureCenter', new THREE.BufferAttribute(outCenter, 3))
  geometry.setAttribute('fractureAxis', new THREE.BufferAttribute(outAxis, 3))
  geometry.setAttribute('fractureParams', new THREE.BufferAttribute(outParams, 3))
}

// Build a plate shell material that hovers on HOME, clamps snugly onto its
// assigned asteroid, rides applyFractureMotion with it, and dissolves cleanly.
function buildAttachedPlateMaterial(body, lift, radius, exitFrame, cfg, fissureUniforms, fractureUniforms) {
  const mat = body.material.clone()
  mat.side = THREE.DoubleSide
  applyPlanetFissure(mat, fissureUniforms)
  applyFractureMotion(mat, fractureUniforms)
  const prevCompile = mat.onBeforeCompile
  const prevKey = mat.customProgramCacheKey()
  mat.customProgramCacheKey = () => `${prevKey}-attached-plates-${cfg.tag}-v1`
  mat.onBeforeCompile = shader => {
    prevCompile.call(mat, shader)
    shader.uniforms.uMotion = { value: lift.texture }
    shader.uniforms.uPlateLift = cfg.lift
    shader.uniforms.uPlateFade = cfg.fade
    shader.uniforms.uPlateOffset = cfg.offset
    shader.uniforms.uPlateRadius = { value: radius }
    shader.uniforms.uPlateFrame = { value: exitFrame }
    shader.uniforms.uFadeStagger = { value: cfg.stagger }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `
        #include <common>
        uniform sampler2D uMotion;
        uniform mat3 uPlateFrame;
        uniform float uPlateLift, uPlateOffset, uPlateRadius;
        attribute float plateId, layer;
        varying vec3 vWall;
        varying float vPlateSeed;
      `)
      .replace(
        'vec3 shardOffset = shardRotate(position - fractureCenter);',
        `
        vec4 pMotion = texelFetch(uMotion, ivec2(int(plateId), 0), 0);
        float pLift = pMotion.w * uPlateLift;
        vec3 pPivot = uPlateFrame * pMotion.xyz * uPlateRadius;
        vec3 pLocal = position - pPivot;
        float pPitch = pLift * (.29 + .16 * sin(plateId * 3.7));
        vec3 pAxis = uPlateFrame * normalize(cross(pMotion.xyz, vec3(0., 1., .15)));
        vec3 pLifted = pPivot + pLocal * cos(pPitch) + cross(pAxis, pLocal) * sin(pPitch)
          + pAxis * dot(pAxis, pLocal) * (1. - cos(pPitch))
          + pPivot * pLift * .195 - pLocal * pLift * .15;
        pLifted -= normalize(position) * max(0., layer - 1.) * (.045 * uPlateRadius);
        pLifted += normalize(position) * uPlateOffset;
        vWall = vec3(layer, pLift, 1. - uPlateLift);
        vPlateSeed = plateId;
        vec3 shardOffset = shardRotate(pLifted - fractureCenter);
        `
      )
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `
        #include <common>
        uniform float uPlateFade, uFadeStagger;
        varying vec3 vWall;
        varying float vPlateSeed;
      `)
      .replace('#include <clipping_planes_fragment>', `
        #include <clipping_planes_fragment>
        if (uPlateFade < 0.999) {
          float pOrder = fract(sin(vPlateSeed * 12.9898) * 43758.5453) * uFadeStagger;
          float pAlpha = smoothstep(pOrder, pOrder + (1.0 - uFadeStagger), uPlateFade);
          float sNoise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          if (sNoise >= pAlpha) discard;
        }
      `)
      .replace('#include <opaque_fragment>', `
        if (vWall.x > .5) {
          float depth = max(0., vWall.x - 1.);
          float wallGlow = clamp(vWall.y + .22, 0., 1.35) * (1. - .35 * vWall.z);
          outgoingLight = diffuseColor.rgb * .34 * (1. - depth)
            + vec3(.22, .88, 2.05) * smoothstep(0., 1., depth) * wallGlow;
        }
        #include <opaque_fragment>
      `)
  }
  return mat
}

// Legacy fallback used by tools/validate-rift.mjs when fractureMeshes is omitted.
function createLegacyRift(body, home, canvas, field) {
  const frame = body.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(home)
  const { geometry, centers } = buildPlates(body.geometry, frame)
  const lift = createLift(centers, canvas)
  const radius = body.geometry.boundingSphere.radius
  const strength = { value: 1 }
  const pressure = { value: 0 }
  const transition = { value: 0 }
  const radiance = { value: 0 }
  const exitFrame = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(frame))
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
  material.customProgramCacheKey = () => 'home-baked-rock-plates-v2'
  material.onBeforeCompile = shader => {
    body.material.onBeforeCompile(shader)
    shader.uniforms.uMotion = { value: lift.texture }
    shader.uniforms.uLift = strength
    shader.uniforms.uPressure = pressure
    shader.uniforms.uRadius = { value: radius }
    shader.uniforms.uFrame = { value: exitFrame }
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
  const mantle = createMantle(pressure, radiance, field)
  mantle.quaternion.copy(frame)
  mantle.scale.setScalar(radius)
  body.add(shell, mantle)
  return {
    motionTexture: lift.texture,
    touch: lift.touchPoint,
    exitFrame,
    bindFragments(materials) {
      for (const m of materials) blendCrust(m, true)
    },
    setProgress(p) {
      const smooth = THREE.MathUtils.smootherstep
      pressure.value = smooth(p, 0, .38)
      transition.value = smooth(p, .22, .42)
      strength.value = 1 + .45 * smooth(p, .14, .42)
      shell.visible = transition.value < 1
      mantle.visible = p < .70
      const size = radius * (1 - .49 * smooth(p, .39, .75))
      mantle.scale.set(size, size * (1 - .38 * smooth(p, .22, .59)), size)
      radiance.value = (0.36 + 0.34 * smooth(p, .06, .34)) * (1 - smooth(p, .393, .70))
      return transition.value > 0
    },
    update(dt, camera) {
      lift.update(dt, camera, mantle)
    },
    dispose() { lift.dispose() },
  }
}

export function createRift(body, home, canvas, field, fractureMeshes = null) {
  if (!fractureMeshes) return createLegacyRift(body, home, canvas, field)

  const {
    fractureAsset,
    outerMesh,
    remainderMesh,
    cutMesh,
    fissureUniforms,
    fractureUniforms,
  } = fractureMeshes

  const frame = body.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(home)
  const exitFrame = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(frame))
  const radius = body.geometry.boundingSphere.radius
  const centers = createPlateCenters()
  const lift = createLift(centers, canvas)

  const shardBuilt = buildPlates(outerMesh.geometry, frame, true, centers)
  const remBuilt = buildPlates(remainderMesh.geometry, frame, true, centers)
  attachPlatesToNearestShard(remBuilt.geometry, centers, frame, outerMesh.geometry)

  const uniforms = {
    exitFrame,
    pressure: { value: 0 },
    plateLift: { value: 1 },
    shardFade: { value: 1 },
    shardOffset: { value: 0 },
    remainderFade: { value: 1 },
    remainderOffset: { value: 0 },
    radiance: { value: 0 },
    coreOpacity: { value: 1 },
    coreGlow: { value: 0 },
  }

  const shardMaterial = buildAttachedPlateMaterial(
    body, lift, radius, exitFrame,
    { tag: 'shard', lift: uniforms.plateLift, fade: uniforms.shardFade, offset: uniforms.shardOffset, stagger: 0.0 },
    fissureUniforms, fractureUniforms
  )
  const remainderMaterial = buildAttachedPlateMaterial(
    body, lift, radius, exitFrame,
    { tag: 'remainder', lift: uniforms.plateLift, fade: uniforms.remainderFade, offset: uniforms.remainderOffset, stagger: 0.35 },
    fissureUniforms, fractureUniforms
  )
  for (const mat of [shardMaterial, remainderMaterial]) {
    if (body.material.userData?.revealColor) mat.userData.revealColor = body.material.userData.revealColor.clone()
    if (body.material.userData?.revealEmission !== undefined) mat.userData.revealEmission = body.material.userData.revealEmission
  }

  const shardShell = new THREE.Mesh(shardBuilt.geometry, shardMaterial)
  shardShell.name = 'Shard interactive plates'
  shardShell.frustumCulled = false

  const remainderShell = new THREE.Mesh(remBuilt.geometry, remainderMaterial)
  remainderShell.name = 'Remainder interactive plates'
  remainderShell.frustumCulled = false

  const innerCore = createInnerCore(radius, uniforms.coreOpacity, uniforms.coreGlow)
  const mantle = createMantle(uniforms.pressure, uniforms.radiance, field)
  mantle.quaternion.copy(frame)
  mantle.scale.setScalar(radius)

  fractureAsset.add(shardShell, remainderShell, innerCore, mantle)

  // Static remainder crust stays hidden; its plates briefly cling to the nearest
  // asteroid and dissolve softly without scattering loose tiles.
  remainderMesh.visible = false

  return {
    motionTexture: lift.texture,
    touch: lift.touchPoint,
    exitFrame,
    materials: [shardMaterial, remainderMaterial],
    bindFragments() {},
    setProgress(p) {
      const smooth = THREE.MathUtils.smootherstep
      uniforms.pressure.value = smooth(p, 0, .38)

      // Both plate layers clamp snugly onto their assigned asteroid as scroll
      // begins and ride the exact same rigid split/arc with zero loose scatter.
      uniforms.plateLift.value = 1 - smooth(p, .06, .30)

      // Shard plates dissolve seamlessly into the identical static outer crust.
      uniforms.shardFade.value = 1 - smooth(p, .40, .56)
      const outerActive = p >= .32
      uniforms.shardOffset.value = outerActive ? .0018 : 0

      // Remainder plates cling briefly to the nearest asteroid, then fade out
      // organically per-plate so no extra geometry clutters the asteroids.
      uniforms.remainderFade.value = 1 - smooth(p, .28, .50)
      uniforms.remainderOffset.value = .0012 * smooth(p, .28, .50)

      // Static outer crust appears underneath once shard plates sit flush.
      outerMesh.visible = outerActive
      shardShell.visible = p < .56
      remainderShell.visible = p < .50
      remainderMesh.visible = false

      // Cut interior rock is visible from frame 0, gently tucked inward on HOME
      // to avoid z-fighting with plate skirts, lerping cleanly to 1.0 on split.
      cutMesh.visible = true
      const cutScale = THREE.MathUtils.lerp(.945, 1.0, smooth(p, .12, .32))
      cutMesh.scale.setScalar(cutScale)

      // Recessed inner mineral core backs Remainder gaps on HOME, fading as shards depart.
      uniforms.coreOpacity.value = 1 - smooth(p, .30, .52)
      uniforms.coreGlow.value = smooth(p, .05, .34)
      innerCore.visible = uniforms.coreOpacity.value > .01
      const coreSize = THREE.MathUtils.lerp(1.0, .52, smooth(p, .26, .52))
      innerCore.scale.setScalar(coreSize)

      // Soft blue Fault smoke mantle adds subtle depth inside the cracks.
      // Keep scale == radius at p = 0 so hover picking matches the planet surface.
      mantle.visible = p < .68
      const mantleSize = radius * (1.0 - .48 * smooth(p, .36, .70))
      mantle.scale.set(mantleSize, mantleSize * (1 - .32 * smooth(p, .22, .56)), mantleSize)
      uniforms.radiance.value = (.22 + .24 * smooth(p, .06, .32)) * (1 - smooth(p, .38, .68))

      // Keep fractureAsset visible continuously so cutMesh shows under lifted plates on HOME.
      return true
    },
    update(dt, camera) {
      lift.update(dt, camera, mantle)
    },
    dispose() {
      lift.dispose()
      shardBuilt.geometry.dispose()
      remBuilt.geometry.dispose()
      shardMaterial.dispose()
      remainderMaterial.dispose()
      innerCore.geometry.dispose()
      innerCore.material.dispose()
      mantle.geometry.dispose()
      mantle.material.dispose()
    },
  }
}
