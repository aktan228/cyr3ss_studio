import * as THREE from 'three'

export const SHARD_OPEN_DISTANCE = 3.2

// The silhouette, the hit test and the material must agree, even after a
// long pause at another stop. Keep the inscription facing the arrival lens.
const AMPLITUDE = [0.293, -0.235, 0.262]
const FREQUENCY = [0.164, 0.262, 0.139]
export function shardIdle(index, time, offset) {
  const phase = time * FREQUENCY[index]
  offset.set(
    Math.sin(phase * 1.4) * 0.011,
    Math.sin(phase * 1.92) * 0.018,
    Math.sin(phase * 0.88) * 0.008
  )
  return AMPLITUDE[index] * Math.sin(phase)
}

export function advanceShardIdle(uniforms, dt) {
  const time = uniforms.uIdleTime.value += dt
  const idle = uniforms.uShardIdle.value
  for (let i = 0; i < idle.length; i++) idle[i].w = shardIdle(i, time, idle[i])
}

// Keep the timing tied to scroll so reversing retraces the same continuous flight.
export function fracturePhases(progress) {
  const rawFlight = THREE.MathUtils.clamp((progress - 0.38) / 0.62, 0, 1)
  const launch = THREE.MathUtils.smootherstep(rawFlight, 0, 0.16)
  const cruise = 1 - Math.pow(1 - rawFlight, 2.1)
  const burst = THREE.MathUtils.lerp(THREE.MathUtils.smootherstep(rawFlight, 0, 1), cruise, launch * 0.72)
  return {
    fissure: THREE.MathUtils.smootherstep(progress, 0, 0.38),
    separation: THREE.MathUtils.smootherstep(progress, 0.38, 0.54),
    burst,
    turn: THREE.MathUtils.smootherstep(progress, 0.42, 0.88),
    arrangement: THREE.MathUtils.smoothstep(progress, 0.78, 1),
    spin: THREE.MathUtils.smootherstep(progress, 0.44, 1) * Math.PI * 2,
  }
}

// Compute each shard's natural quadratic Bézier control point P1 along its
// radial explosion vector plus forward corridor impulse so the pieces fan out
// smoothly into the scene and settle on their targets without a boomerang kink.
export function assignBurstExits(centers, _exits, stops) {
  const origin = centers.reduce((sum, c) => sum.addScaledVector(c, 1 / centers.length), new THREE.Vector3())
  const corridorForward = stops[0].clone().sub(origin).normalize()
  const leg = stops[0].distanceTo(origin)
  // Keep the first rock inside the lens as the two lighter silhouettes
  // clear either side. The camera can pick up its trail without a cut.
  const spread = leg * 0.44
  return centers.map((center, i) => {
    const radial = center.clone().sub(origin)
    const perp = radial.clone().addScaledVector(corridorForward, -radial.dot(corridorForward))
    if (perp.lengthSq() < 1e-4) perp.set(1, 0, 0).cross(corridorForward)
    perp.normalize()
    const forwardKick = stops[i].clone().sub(origin).dot(corridorForward) * 0.24
    return center.clone().addScaledVector(perp, spread * (i === 0 ? .38 : 1))
      .addScaledVector(corridorForward, forwardKick)
  })
}

export function createFractureUniforms() {
  return {
    uBreak: { value: 0 },
    uFissure: { value: 0 },
    uOpeningOrigin: { value: new THREE.Vector3() },
    uBurst: { value: 0 },
    uSpin: { value: 0 },
    uIdleTime: { value: 0 },
    uShardIdle: { value: Array.from({ length: 3 }, () => new THREE.Vector4(0, 0, 0, 0)) },
    uBurstTargets: { value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] },
    uTurn: { value: 0 },
    uArrange: { value: 0 },
    uShardTurns: { value: Array.from({ length: 3 }, () => new THREE.Vector4(0, 1, 0, 0)) },
    uShardTargets: { value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] },
  }
}

export function applyFractureMotion(material, uniforms) {
  const previous = material.onBeforeCompile
  const key = material.customProgramCacheKey()
  material.onBeforeCompile = shader => {
    previous.call(material, shader)
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `
      #include <common>
      attribute vec3 fractureCenter;
      attribute vec3 fractureAxis;
      attribute vec4 shardRelief;
      attribute vec3 fractureParams;
      uniform float uFissure;
      uniform vec3 uOpeningOrigin;
      uniform float uBreak;
      uniform float uBurst;
      uniform float uSpin;
      uniform vec4 uShardIdle[3];
      uniform vec3 uBurstTargets[3];
      uniform float uTurn;
      uniform float uArrange;
      uniform vec4 uShardTurns[3];
      uniform vec3 uShardTargets[3];
      float shardPhase(float progress) {
        return smoothstep(fractureParams.z * 0.10, 1.0, progress);
      }
      float plateLift() {
        return smoothstep(0.15 + fractureParams.z * 0.22, 1.0, uFissure) * (1.0 - uBreak);
      }
      vec3 shardRotate(vec3 v) {
        vec4 turn = uShardTurns[0];
        if (fractureParams.z > 0.5) turn = uShardTurns[1];
        if (fractureParams.z > 1.5) turn = uShardTurns[2];
        vec3 axis = turn.xyz;
        float angle = turn.w * shardPhase(uTurn);
        float c = cos(angle), s = sin(angle);
        vec3 aligned = v * c + cross(axis, v) * s + axis * dot(axis, v) * (1.0 - c);
        vec3 spinAxis = normalize(fractureAxis);
        // Each blade rotates through its own limited arc before aligning
        // with the authored arrival frame. The end tangent is zero.
        float spinProgress = shardPhase(uSpin / 6.28318530718);
        float arc = fractureParams.z < .5 ? .72 : (fractureParams.z < 1.5 ? -1.61 : 1.03);
        float spinAngle = sin(spinProgress * 3.14159265) * arc + .046 * plateLift() * sign(arc);
        spinAngle += uShardIdle[int(fractureParams.z)].w * uArrange;
        float sc = cos(spinAngle), ss = sin(spinAngle);
        return aligned * sc + cross(spinAxis, aligned) * ss + spinAxis * dot(spinAxis, aligned) * (1.0 - sc);
      }
    `)
    shader.vertexShader = shader.vertexShader.replace('#include <beginnormal_vertex>', `
      #include <beginnormal_vertex>
      float weathering = smoothstep(.07, .74, uBurst);
      float radialScale = 1. + weathering * shardRelief.w;
      vec3 radialDir = position - fractureCenter;
      radialDir /= max(.000001, length(radialDir));
      vec3 slope = shardRelief.xyz * (weathering / radialScale);
      objectNormal = shardRotate(normalize(objectNormal - slope * dot(radialDir, objectNormal)));
      #ifdef USE_TANGENT
        objectTangent = shardRotate(normalize(objectTangent + radialDir * dot(slope, objectTangent)));
      #endif
    `)
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vec3 burstTarget = uBurstTargets[0];
      if (fractureParams.z > 0.5) burstTarget = uBurstTargets[1];
      if (fractureParams.z > 1.5) burstTarget = uBurstTargets[2];
      vec3 target = uShardTargets[0];
      if (fractureParams.z > 0.5) target = uShardTargets[1];
      if (fractureParams.z > 1.5) target = uShardTargets[2];
      vec3 openingOffset = fractureCenter - uOpeningOrigin;
      float pressure = smoothstep(.16 + .11 * fractureParams.z, 1., uFissure);
      vec3 fissureCenter = fractureCenter + openingOffset * (.119 * pressure);
      // Release the heavier core more slowly, then catch up before arrival.
      // The derivative stays positive for all three pieces, including rewind.
      float inertia = fractureParams.z < .5 ? -.044 : (fractureParams.z < 1.5 ? .086 : .021);
      float arcT = uBurst + inertia * uBurst * (1. - uBurst);
      float invArc = 1.0 - arcT;
      vec3 arcCenter = invArc * invArc * fissureCenter + 2.0 * invArc * arcT * burstTarget + arcT * arcT * target;
      vec3 shardOffset = shardRotate(position - fractureCenter) * radialScale;
      transformed = shardOffset + arcCenter;
      vec3 idleOffset = uShardIdle[int(fractureParams.z)].xyz;
      transformed += idleOffset * uArrange;
    `)
  }
  material.customProgramCacheKey = () => `${key}-persistent-c3-fragments-v4`
  material.needsUpdate = true
}
