import * as THREE from 'three'

// Complete each phase before starting the next; reverse scroll retraces it.
export function fracturePhases(progress) {
  return {
    separation: THREE.MathUtils.smoothstep(progress, 0, 0.18),
    burst: THREE.MathUtils.smoothstep(progress, 0.18, 0.70),
    turn: THREE.MathUtils.smoothstep(progress, 0.18, 0.64),
    erosion: THREE.MathUtils.smoothstep(progress, 0.20, 0.72),
    arrangement: THREE.MathUtils.smoothstep(progress, 0.78, 1),
  }
}

// Choose which original piece goes to each stop without crossing their paths.
// Closest approach of each pair of linear paths is an analytic quadratic minimum.
export function assignShardTargets(centers, targets) {
  const orders = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]
  let best = -Infinity, selected = orders[0]
  for (const order of orders) {
    let clearance = Infinity
    for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) {
      const start = centers[i].clone().sub(centers[j]).multiplyScalar(4)
      const travel = targets[order[i]].clone().sub(targets[order[j]]).sub(start)
      const t = travel.lengthSq() > 0 ? THREE.MathUtils.clamp(-start.dot(travel) / travel.lengthSq(), 0, 1) : 0
      clearance = Math.min(clearance, start.addScaledVector(travel, t).length())
    }
    if (clearance > best) { best = clearance; selected = order }
  }
  return selected.map(index => targets[index])
}

export function createFractureUniforms() {
  return {
    uBreak: { value: 0 },
    uBurst: { value: 0 },
    uSpin: { value: 0 },
    uIdleTime: { value: 0 },
    uBurstTargets: { value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] },
    uTurn: { value: 0 },
    uArrange: { value: 0 },
    uErode: { value: 0 },
    uFlightAxis: { value: new THREE.Vector3(0, 0, 1) },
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
      attribute vec3 asteroidPosition;
      attribute vec3 asteroidNormal;
      attribute vec3 fractureCenter;
      attribute vec3 fractureAxis;
      attribute vec3 fractureParams;
      uniform float uBreak;
      uniform float uBurst;
      uniform float uSpin;
      uniform float uIdleTime;
      uniform vec3 uBurstTargets[3];
      uniform float uTurn;
      uniform float uArrange;
      uniform float uErode;
      uniform vec3 uFlightAxis;
      uniform vec3 uShardTargets[3];
      vec3 shardRotate(vec3 v) {
        vec3 normal = normalize(fractureCenter);
        vec3 axis = cross(normal, uFlightAxis);
        axis = length(axis) < 0.001 ? normalize(fractureAxis) : normalize(axis);
        float angle = acos(clamp(dot(normal, uFlightAxis), -1.0, 1.0)) * uTurn;
        float c = cos(angle), s = sin(angle);
        vec3 aligned = v * c + cross(axis, v) * s + axis * dot(axis, v) * (1.0 - c);
        vec3 spinAxis = normalize(fractureAxis);
        float spinAngle = uSpin * fractureParams.x;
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
      vec3 erodedNormal = mix(objectNormal, asteroidNormal, uErode);
      if (length(erodedNormal) < 0.001) erodedNormal = asteroidNormal;
      objectNormal = shardRotate(normalize(erodedNormal));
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
      float opening = uBreak;
      vec3 erodedPosition = mix(position, asteroidPosition, uErode);
      vec3 separatedCenter = mix(fractureCenter, fractureCenter * 4.0, opening);
      transformed = shardRotate(erodedPosition - fractureCenter) + mix(mix(separatedCenter, burstTarget, uBurst), target, uArrange);
      float idlePhase = fractureParams.z * 2.1;
      vec3 idleOffset = vec3(
        (sin(uIdleTime * 0.37 + idlePhase) - sin(idlePhase)) * 0.025,
        (sin(uIdleTime * 0.51 + idlePhase) - sin(idlePhase)) * 0.035,
        (cos(uIdleTime * 0.29 + idlePhase) - cos(idlePhase)) * 0.018);
      transformed += idleOffset * uArrange;
      #ifdef ROCK_SURFACE
        vRockPosition = erodedPosition;
      #endif
    `)
  }
  material.customProgramCacheKey = () => `${key}-three-eroding-asteroids-idle-v5`
  material.needsUpdate = true
}
