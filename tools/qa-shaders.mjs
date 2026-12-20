// Compile and link only, in a blank WebGL2 context. No site, network or frames.
// Same optional Playwright and Chrome installation as qa-journey.mjs.
import { createRequire } from 'node:module'
import { build } from 'esbuild'
import assert from 'node:assert/strict'

const { chromium } = createRequire(import.meta.url)('playwright')
const entry = `
import * as T from 'three'
import { applyCrustSurface, applyRockSurface, mineralField } from './RockSurface.js'
import { createPlanetEngraving, applyPlanetEngraving } from './PlanetEngraving.js'
import { applyPlanetFissure, createFissureUniforms } from './PlanetFissure.js'
import { applyFractureMotion, createFractureUniforms } from './FractureMotion.js'
import { createRift } from './RiftSurface.js'
import { particleVertex, particleFragment, velocityShader, offsetShader } from './InstagramShaders.js'
import InstagramContainerRings from './InstagramContainerRings.js'
import TransitDebris from './TransitDebris.js'
import PlanetBurst from './PlanetBurst.js'

const renderer = new T.WebGLRenderer()
const scene = new T.Scene(), camera = new T.PerspectiveCamera()
const body = new T.Mesh(new T.SphereGeometry(1, 32, 24))
body.geometry.computeBoundingSphere()
const home = new T.Quaternion(), field = mineralField()
const engraving = createPlanetEngraving(body, home)
const cuts = new T.MeshStandardMaterial()
applyRockSurface(cuts, { field, glow: true, heat: {value:1}, veins: {value:1} })
applyFractureMotion(cuts, createFractureUniforms())
scene.add(new T.Mesh(body.geometry, cuts), new T.DirectionalLight())
for (const shard of [true, false]) {
  const mat = new T.MeshStandardMaterial({map:new T.Texture(),normalMap:new T.Texture(),emissiveMap:new T.Texture()})
  applyCrustSurface(mat, field)
  applyPlanetEngraving(mat, engraving, {value:1}, shard ? {} : null)
  applyPlanetFissure(mat, createFissureUniforms(1, home))
  const mesh = new T.Mesh(body.geometry.clone(), mat)
  if (shard) applyFractureMotion(mat, createFractureUniforms())
  else createRift(body, home, renderer.domElement, mesh, field)
  scene.add(mesh)
}
scene.add(new PlanetBurst(1.65, false).group)
new TransitDebris({scene})
new InstagramContainerRings(scene, { uTime: {value: 0}, uMotion: {value: 1} })
scene.add(new T.Points(body.geometry, new T.ShaderMaterial({
  vertexShader: particleVertex, fragmentShader: particleFragment,
})))
// Mirror the dependency uniforms and grid define from GPUComputationRenderer.
for (const fragment of [velocityShader, offsetShader]) {
  const shader = new T.ShaderMaterial({
    defines: { resolution: 'vec2(192.,192.)' },
    fragmentShader: 'uniform sampler2D textureOffset, textureVelocity; ' + fragment,
  })
  scene.add(new T.Mesh(new T.PlaneGeometry(), shader))
}
scene.traverse(node => { node.visible = true })
renderer.compile(scene, camera)
const gl = renderer.getContext()
globalThis.report = renderer.info.programs.map(({program, name}) => ({
  name, linked: gl.getProgramParameter(program,gl.LINK_STATUS),
  log: [gl.getProgramInfoLog(program), ...gl.getAttachedShaders(program).map(s => gl.getShaderInfoLog(s))].filter(Boolean)
}))
renderer.dispose()
`
const bundle = await build({ stdin: { contents: entry, resolveDir: process.cwd() + '/src/Experience/World' },
  bundle: true, write: false, platform: 'browser' })
const browser = await chromium.launch({ channel: process.env.QA_BROWSER || 'chrome', headless: true })
try {
  const page = await browser.newPage()
  const result = await page.evaluate(bundle.outputFiles[0].text + '\n globalThis.report')
  assert(result.length >= 13)
  for (const program of result) assert(program.linked, JSON.stringify(program))
  console.log(result.length, 'WebGL programs linked')
} finally {
  await browser.close()
}
