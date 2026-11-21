import * as THREE from 'three'

export const SHARD_OPEN_DISTANCE = 2.4

// Complete each phase before starting the next; reverse scroll retraces it.
export function fracturePhases(progress) {
  return {
    separation: THREE.MathUtils.smootherstep(progress, 0.43, 0.53),
    burst: THREE.MathUtils.smootherstep(progress, 0.56, 0.753),
    turn: THREE.MathUtils.smootherstep(progress, 0.53, 0.70),
    erosion: THREE.MathUtils.smootherstep(progress, 0.53, 0.76),
    arrangement: THREE.MathUtils.smoothstep(progress, 0.78, 1),
    spin: THREE.MathUtils.smootherstep(progress, 0.78, 1) * Math.PI * 2,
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
      const start = centers[i].clone().sub(centers[j]).multiplyScalar(SHARD_OPEN_DISTANCE)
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
    uShardHandoff: { value: 0 },
    uBurst: { value: 0 },
    uSpin: { value: 0 },
    uIdleTime: { value: 0 },
    uShardVisibility: { value: new THREE.Vector3(1, 1, 1) },
    uGuideShard: { value: -1 },
    uGuideStrength: { value: 0 },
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
      varying float vShardId;
      varying vec3 vGuideLocal;
      uniform float uGuideShard;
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
      float shardDepthScale() {
        return abs(fractureParams.z - uGuideShard) < 0.5 ? 1.0 + 0.5 * uArrange : 1.0;
      }
      float shardPhase(float progress) {
        return smoothstep(fractureParams.z * 0.10, 1.0, progress);
      }
      vec3 shardRotate(vec3 v) {
        vec3 normal = normalize(fractureCenter);
        vec3 axis = cross(normal, uFlightAxis);
        axis = length(axis) < 0.001 ? normalize(fractureAxis) : normalize(axis);
        float angle = acos(clamp(dot(normal, uFlightAxis), -1.0, 1.0)) * shardPhase(uTurn);
        float c = cos(angle), s = sin(angle);
        vec3 aligned = v * c + cross(axis, v) * s + axis * dot(axis, v) * (1.0 - c);
        vec3 spinAxis = normalize(fractureAxis);
        // Accumulate full revolutions during the visible flight. Integer turns
        // leave the viewing pose unchanged and reverse scroll retraces them.
        float spinProgress = shardPhase(uSpin / 6.28318530718);
        float turns = fractureParams.z < 0.5 ? 1.0 : (fractureParams.z < 1.5 ? -1.0 : 2.0);
        float spinAngle = spinProgress * 6.28318530718 * turns;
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
      vec3 erodedNormal = mix(objectNormal, asteroidNormal, shardPhase(uErode));
      if (length(erodedNormal) < 0.001) erodedNormal = asteroidNormal;
      objectNormal = shardRotate(normalize(erodedNormal));
      // Inverse transpose of the depth stretch keeps lighting on the thicker rock correct.
      objectNormal += uFlightAxis * dot(objectNormal, uFlightAxis) * (1.0 / shardDepthScale() - 1.0);
      objectNormal = normalize(objectNormal);
      #ifdef USE_TANGENT
        objectTangent = shardRotate(objectTangent);
        objectTangent += uFlightAxis * dot(objectTangent, uFlightAxis) * (shardDepthScale() - 1.0);
        objectTangent = normalize(objectTangent);
      #endif
    `)
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vShardId = fractureParams.z;
      vGuideLocal = asteroidPosition - fractureCenter;
      vec3 burstTarget = uBurstTargets[0];
      if (fractureParams.z > 0.5) burstTarget = uBurstTargets[1];
      if (fractureParams.z > 1.5) burstTarget = uBurstTargets[2];
      vec3 target = uShardTargets[0];
      if (fractureParams.z > 0.5) target = uShardTargets[1];
      if (fractureParams.z > 1.5) target = uShardTargets[2];
      float opening = shardPhase(uBreak);
      float shardBurst = shardPhase(uBurst), shardArrange = shardPhase(uArrange);
      vec3 erodedPosition = mix(position, asteroidPosition, shardPhase(uErode));
      vec3 separatedCenter = mix(fractureCenter, fractureCenter * ${SHARD_OPEN_DISTANCE.toFixed(1)}, opening);
      vec3 shardOffset = shardRotate(erodedPosition - fractureCenter);
      shardOffset += uFlightAxis * dot(shardOffset, uFlightAxis) * (shardDepthScale() - 1.0);
      transformed = shardOffset + mix(mix(separatedCenter, burstTarget, shardBurst), target, shardArrange);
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
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `
      #include <common>
      uniform vec3 uShardVisibility;
      uniform float uShardHandoff;
      varying float vShardId;
      varying vec3 vGuideLocal;
      uniform float uGuideShard;
      uniform float uGuideStrength;
    `).replace('#include <clipping_planes_fragment>', `
      #include <clipping_planes_fragment>
      float shardVisibility = vShardId < 0.5 ? uShardVisibility.x : (vShardId < 1.5 ? uShardVisibility.y : uShardVisibility.z);
      float screenDoor = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
      if (min(shardVisibility, uShardHandoff) <= screenDoor) discard;
    `)
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      if (abs(vShardId - uGuideShard) < 0.5) {
        // A broken mineral seam catches cold light on one side of the silhouette.
        vec3 guideDirection = normalize(vGuideLocal + vec3(0.00001));
        float guideBand = 1.0 - smoothstep(0.08, 0.30,
          abs(guideDirection.y + guideDirection.x * 0.35 + sin(guideDirection.z * 9.0) * 0.06));
        float guideSide = smoothstep(-0.35, 0.15, guideDirection.x);
        float guideEdge = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.0);
        outgoingLight *= 1.0 - uGuideStrength * 0.20;
        outgoingLight += vec3(0.025, 0.40, 1.15) * guideSide
          * (guideBand * 0.75 + guideEdge * 0.65) * uGuideStrength;
      }
      #include <opaque_fragment>
    `)
  }
  material.customProgramCacheKey = () => `${key}-thicker-first-asteroid-burst-v11`
  material.needsUpdate = true
}
