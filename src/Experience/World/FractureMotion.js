import * as THREE from 'three'

export const SHARD_OPEN_DISTANCE = 3.2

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
  const spread = leg * 0.44
  return centers.map((center, i) => {
    const radial = center.clone().sub(origin)
    const perp = radial.clone().addScaledVector(corridorForward, -radial.dot(corridorForward))
    if (perp.lengthSq() < 1e-4) perp.set(1, 0, 0).cross(corridorForward)
    perp.normalize()
    const forwardKick = stops[i].clone().sub(origin).dot(corridorForward) * 0.24
    return center.clone().addScaledVector(perp, spread).addScaledVector(corridorForward, forwardKick)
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
      attribute vec3 fractureParams;
      uniform float uFissure;
      uniform vec3 uOpeningOrigin;
      uniform float uBreak;
      uniform float uBurst;
      uniform float uSpin;
      uniform float uIdleTime;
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
        // Accumulate full revolutions during the visible flight. Integer turns
        // leave the viewing pose unchanged and reverse scroll retraces them.
        float spinProgress = shardPhase(uSpin / 6.28318530718);
        float turns = fractureParams.z < 0.5 ? 1.0 : (fractureParams.z < 1.5 ? -1.0 : 2.0);
        float spinAngle = spinProgress * 6.28318530718 * turns + 0.09 * plateLift() * sign(turns);
        float sc = cos(spinAngle), ss = sin(spinAngle);
        vec3 spun = aligned * sc + cross(spinAxis, aligned) * ss + spinAxis * dot(spinAxis, aligned) * (1.0 - sc);
        float idleSpeed = fractureParams.z < 0.5 ? 0.12 : (fractureParams.z < 1.5 ? -0.085 : 0.105);
        float idleAngle = uIdleTime * idleSpeed * uArrange;
        float ic = cos(idleAngle), is = sin(idleAngle);
        return spun * ic + cross(spinAxis, spun) * is + spinAxis * dot(spinAxis, spun) * (1.0 - ic);
      }
    `)
    shader.vertexShader = shader.vertexShader.replace('#include <beginnormal_vertex>', `
      #include <beginnormal_vertex>
      objectNormal = shardRotate(objectNormal);
      #ifdef USE_TANGENT
        objectTangent = shardRotate(objectTangent);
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
      vec3 fissureCenter = fractureCenter + openingOffset * (0.24 * smoothstep(0.15, 1.0, uFissure));
      float arcT = uBurst;
      float invArc = 1.0 - arcT;
      vec3 arcCenter = invArc * invArc * fissureCenter + 2.0 * invArc * arcT * burstTarget + arcT * arcT * target;
      vec3 shardOffset = shardRotate(position - fractureCenter);
      transformed = shardOffset + arcCenter;
      float idlePhase = fractureParams.z * 2.1;
      vec3 idleOffset = vec3(
        (sin(uIdleTime * 0.37 + idlePhase) - sin(idlePhase)) * 0.025,
        (sin(uIdleTime * 0.51 + idlePhase) - sin(idlePhase)) * 0.035,
        (cos(uIdleTime * 0.29 + idlePhase) - cos(idlePhase)) * 0.018);
      transformed += idleOffset * uArrange;
    `)
  }
  material.customProgramCacheKey = () => `${key}-persistent-c3-fragments-v2`
  material.needsUpdate = true
}
