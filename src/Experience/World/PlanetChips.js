import * as THREE from 'three'
import { WAVE_HEIGHT, WAVE_SLOPE } from './PlanetFissure.js'

export function createPlanetChips(body, homeQuaternion, radius, mobile) {
  const { map, emissiveMap } = body.material
  if (!emissiveMap?.image) return
  const canvas = document.createElement('canvas')
  canvas.width = 768
  canvas.height = 384
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) return
  context.drawImage(emissiveMap.image, 0, 0, canvas.width, canvas.height)
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height)
  const positions = body.geometry.attributes.position
  const uvs = body.geometry.attributes['uv' + (emissiveMap.channel || '')]
  const colorChannel = 'uv' + (map?.channel || '')
  const colorUvs = body.geometry.attributes[colorChannel]
  const indices = body.geometry.index
  if (!uvs || !colorUvs) return
  emissiveMap.updateMatrix()
  const vertices = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  const uv = new THREE.Vector2(), center = new THREE.Vector3(), home = new THREE.Vector3()
  const inverseHome = homeQuaternion.clone().invert()
  const cells = new Map()
  const step = mobile ? 0.17 : 0.125
  for (let i = 0; i < (indices?.count ?? positions.count); i += 3) {
    const ids = vertices.map((vertex, j) => {
      const id = indices ? indices.getX(i + j) : i + j
      vertex.fromBufferAttribute(positions, id)
      return id
    })
    center.copy(vertices[0]).add(vertices[1]).add(vertices[2]).multiplyScalar(1 / 3)
    home.copy(center).applyMatrix4(body.matrixWorld).applyQuaternion(inverseHome).divideScalar(radius)
    if (Math.abs(home.y - (home.x * WAVE_SLOPE + WAVE_HEIGHT)) > 0.69) continue
    uv.set(
      (uvs.getX(ids[0]) + uvs.getX(ids[1]) + uvs.getX(ids[2])) / 3,
      (uvs.getY(ids[0]) + uvs.getY(ids[1]) + uvs.getY(ids[2])) / 3,
    )
    emissiveMap.transformUv(uv)
    const px = Math.min(canvas.width - 1, Math.floor(uv.x * canvas.width))
    const py = Math.min(canvas.height - 1, Math.floor(uv.y * canvas.height))
    const offset = (py * canvas.width + px) * 4
    const strength = Math.max(data[offset], data[offset + 1], data[offset + 2])
    if (strength < 27) continue
    const cell = [home.x, home.y, home.z].map(value => Math.floor(value / step)).join(',')
    if (strength > (cells.get(cell)?.strength ?? 0)) {
      cells.set(cell, { ids, strength, center: center.clone(), home: home.clone() })
    }
  }
  if (!cells.size) return

  const position = [], texcoords = [], color = [], pivots = [], directions = [], timings = []
  const axis = new THREE.Vector3(1, WAVE_SLOPE, 0).normalize().applyQuaternion(homeQuaternion)
    .transformDirection(body.matrixWorld.clone().invert())
  const origin = body.geometry.boundingSphere.center
  for (const { ids, center, home } of cells.values()) {
    const normal = center.clone().sub(origin).normalize()
    const seed = (Math.sin(ids[0] * 78.23) * 43758.54) % 1
    const size = 1.35 + Math.abs(seed) * 1.9
    const thickness = 0.006 + Math.abs(seed) * 0.014
    const top = ids.map(id => new THREE.Vector3().fromBufferAttribute(positions, id).lerp(center, 1 - size))
    const bottom = top.map(vertex => vertex.clone().addScaledVector(normal, -thickness))
    const uvCenter = new THREE.Vector2(
      ids.reduce((sum, id) => sum + colorUvs.getX(id), 0) / 3,
      ids.reduce((sum, id) => sum + colorUvs.getY(id), 0) / 3,
    )
    const faceUvs = ids.map(id => new THREE.Vector2().fromBufferAttribute(colorUvs, id).lerp(uvCenter, 1 - size))
    const distanceToWave = Math.abs(home.y - (home.x * WAVE_SLOPE + WAVE_HEIGHT))
    const delay = 0.19 + (home.x + 1) * 0.043 + distanceToWave * 0.12
    const drift = Math.sign(home.x) * (0.06 + Math.abs(seed) * 0.22)
    const vertex = (point, index, tint) => {
      position.push(...point)
      texcoords.push(...faceUvs[index])
      color.push(tint, tint, tint)
      pivots.push(...center)
      directions.push(...normal)
      timings.push(delay, drift, seed)
    }
    top.forEach((point, i) => vertex(point, i, 1))
    for (const i of [2, 1, 0]) vertex(bottom[i], i, 0.38)
    for (let i = 0; i < 3; i++) {
      const next = (i + 1) % 3
      vertex(top[next], next, 0.56)
      vertex(top[i], i, 0.56)
      vertex(bottom[i], i, 0.42)
      vertex(top[next], next, 0.56)
      vertex(bottom[i], i, 0.42)
      vertex(bottom[next], next, 0.42)
    }
  }
  const geometry = new THREE.BufferGeometry()
  for (const [name, values] of Object.entries({ position, color, aPivot: pivots, aOutward: directions, aTiming: timings })) {
    geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, 3))
  }
  geometry.setAttribute(colorChannel, new THREE.Float32BufferAttribute(texcoords, 2))
  geometry.computeVertexNormals()
  const material = new THREE.MeshStandardMaterial({
    map, roughness: 0.92, vertexColors: true,
    emissive: 0x192438, emissiveIntensity: 0.24,
  })
  const progress = { value: 0 }
  material.onBeforeCompile = shader => {
    shader.uniforms.uChipProgress = progress
    shader.uniforms.uChipAxis = { value: axis }
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `
      #include <common>
      uniform float uChipProgress;
      uniform vec3 uChipAxis;
      attribute vec3 aPivot, aOutward, aTiming;
      varying float vChipAge;
      vec3 rotateChip(vec3 v, vec3 axis, float angle) {
        return v * cos(angle) + cross(axis, v) * sin(angle) + axis * dot(axis, v) * (1.0 - cos(angle));
      }
    `).replace('#include <beginnormal_vertex>', `
      #include <beginnormal_vertex>
      float age = smoothstep(aTiming.x, 0.65, uChipProgress);
      vec3 slide = uChipAxis - aOutward * dot(uChipAxis, aOutward);
      vec3 hinge = normalize(cross(aOutward, uChipAxis) + vec3(0.0001));
      float angle = (0.75 + abs(aTiming.z)) * age * sign(aTiming.y);
      objectNormal = rotateChip(objectNormal, hinge, angle);
    `).replace('#include <begin_vertex>', `
      #include <begin_vertex>
      transformed = aPivot + rotateChip(position - aPivot, hinge, angle)
        + aOutward * (0.075 * sqrt(age) + 0.37 * age * age) + slide * aTiming.y * age;
      vChipAge = age;
    `)
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `
      #include <common>
      uniform float uChipProgress;
      varying float vChipAge;
    `).replace('#include <clipping_planes_fragment>', `
      #include <clipping_planes_fragment>
      float keep = smoothstep(0.0, 0.04, vChipAge) * (1.0 - smoothstep(0.54, 0.69, uChipProgress));
      if (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) >= keep) discard;
    `)
  }
  material.customProgramCacheKey = () => 'planet-textured-chips-v1'
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'Chips anchored to the baked cracks'
  mesh.frustumCulled = false
  mesh.visible = false
  body.parent.add(mesh)
  return { mesh, progress }
}
