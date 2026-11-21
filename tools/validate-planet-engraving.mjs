import assert from 'node:assert/strict'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
const root = path.resolve(process.argv[2] || path.join(import.meta.dirname, '..'))
const load = file => import(pathToFileURL(path.join(root, file)).href)
const THREE = await load('node_modules/three/build/three.module.js')
const { createPlanetEngraving, applyPlanetEngraving, logoContours, signedPolygonDistance } = await load('src/Experience/World/PlanetEngraving.js')
const { applyCrackingMotion } = await load('src/Experience/World/CrackingShell.js')
const { applyRockSurface } = await load('src/Experience/World/RockSurface.js')

const contours = logoContours()
assert.ok(signedPolygonDistance(-0.38, 0, contours[0]) < 0, 'C stroke must be carved')
assert.ok(signedPolygonDistance(-0.1, 0, contours[0]) > 0, 'C counter remains rock')
assert.ok(signedPolygonDistance(0.26, -0.28, contours[1]) < 0, '3 lower stroke must be carved')
const body = new THREE.Mesh(new THREE.SphereGeometry(0.66, 32, 24), new THREE.MeshStandardMaterial())
body.geometry.computeBoundingSphere()
body.rotation.set(0.3, 1.1, -0.2)
const home = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.12, 2.15, 0, 'YXZ'))
const engraving = createPlanetEngraving(body, home)
const front = new THREE.Vector3(0, 0, 1).applyQuaternion(home).multiplyScalar(0.66)
const frontLocal = body.worldToLocal(front.clone()).applyMatrix4(engraving.uniforms.uEngravingFrame.value)
assert.ok(Math.abs(frontLocal.x) < 1e-6 && Math.abs(frontLocal.y) < 1e-6 && frontLocal.z > 0.99, 'Logo faces the initial camera, even with transformed imported geometry')
const back = body.worldToLocal(front.clone().negate()).applyMatrix4(engraving.uniforms.uEngravingFrame.value)
assert.ok(back.z < -0.99, 'Back hemisphere is excluded')
const field = engraving.uniforms.uEngravingField.value
assert.equal(field.image.data.length, 256 * 256 * 4)
assert.ok(field.image.data.some(v => v < 100) && field.image.data.some(v => v > 200))
// The existing brand-blue hook expands the emission chunk before our hook.
body.material.onBeforeCompile = shader => {
  shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', THREE.ShaderChunk.emissivemap_fragment)
}
applyPlanetEngraving(body.material, engraving)
const variants = [body.material]
for (const hook of [applyCrackingMotion]) {
  const crust = body.material.clone()
  crust.defines = { ...body.material.defines }
  crust.onBeforeCompile = body.material.onBeforeCompile
  crust.customProgramCacheKey = body.material.customProgramCacheKey
  hook(crust, { uCrack: { value: 0 }, uRelease: { value: 0 } })
  variants.push(crust)
}
for (const [variantIndex, material] of variants.entries()) {
  const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader }
  material.onBeforeCompile(shader)
  assert.equal(shader.uniforms.uEngravingField, engraving.uniforms.uEngravingField)
  assert.equal((shader.vertexShader.match(/vEngravingPosition =/g) || []).length, 1)
  assert.ok(shader.fragmentShader.includes('dFdx(carvedHeight)'), 'Cavity has inset bevel normals')
  assert.ok(shader.fragmentShader.includes('totalEmissiveRadiance += (wallGlow + fissureGlow) * uEngravingReveal'),
    'Only the inner wall and cracks emit light, gated by the engraving reveal')
  assert.ok(shader.fragmentShader.includes('smoothstep(0.48, 0.70'), 'No mirrored logo on back')
  assert.ok(material.defines.PLANET_ENGRAVING, 'Cloned crusts retain engraving')
  assert.ok(material.customProgramCacheKey().includes('carved-c3'))
  if (variantIndex > 0) {
    // Regression: two hooks append after begin_vertex. A late static carve
    // used to reset both the released position and its fade on every frame.
    const activeVertex = shader.vertexShader.replace(/#ifndef CRACKING_MOTION[\s\S]*?#endif/g, '')
    const transforms = [...activeVertex.matchAll(/\btransformed\s*=\s*([^;]+);/g)]
    assert.ok(transforms.at(-1)[1].startsWith('crackingRotate('), 'The final position must be the moving fragment, not the original engraved sphere')
    assert.equal(material.defines.CRACKING_MOTION, 1, 'The composed shader identifies the motion owner')
    assert.ok(activeVertex.indexOf('vEngravingStrength = 1.0;') < activeVertex.indexOf('vEngravingStrength = 1.0 - release;'), 'Capture before motion; never reset release fade afterward')
    assert.ok(activeVertex.indexOf('vEngravingPosition = engravingCoordinates(position);') < activeVertex.indexOf('vec3 rockPosition ='), 'Keep engraving coordinates on the source surface before release')
  }
}
const cutMaterials = [0.12, 1].map(glowStrength => {
  const material = new THREE.MeshStandardMaterial()
  applyRockSurface(material, { glow: true, glowStrength })
  const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader }
  material.onBeforeCompile(shader)
  assert.ok(shader.fragmentShader.includes(`blueHeat * 2.0 * ${glowStrength.toFixed(3)}`), 'Cracking cuts can dim without altering the default asteroid material')
  return material
})
assert.notEqual(cutMaterials[0].customProgramCacheKey(), cutMaterials[1].customProgramCacheKey(), 'Different heat levels need distinct compiled programs')
cutMaterials.forEach(material => material.dispose())
let disposed = false
field.addEventListener('dispose', () => { disposed = true })
engraving.dispose(); assert.ok(disposed, 'The shared generated GPU texture is released')
variants.forEach(material => material.dispose()); body.geometry.dispose()
console.log('C3 alignment, final animated vertex position, release fade order, isolated cut glow, shader composition and disposal passed.')
