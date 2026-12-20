// Run after vite build. Playwright can be supplied separately via NODE_PATH.
import { createRequire } from 'node:module'
import { createServer, preview } from 'vite'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

const { chromium } = createRequire(import.meta.url)('playwright')
const label = process.argv[2] || 'journey'
assert.match(label, /^[a-zA-Z0-9_-]+$/)
const dir = '.migration-backups/' + label
await mkdir(dir, { recursive: true })
const browser = await chromium.launch({ channel: process.env.QA_BROWSER || 'chrome', headless: true })
delete process.env.TEST_URL
let server, api
try {
  api = await import('../server/api-fixture.mjs')
  const local = { port: 4197, host: '127.0.0.1', proxy: { '/api': api.baseUrl } }
  if (process.env.QA_DEV) {
    server = await createServer({server:local})
    await server.listen()
  } else server = await preview({ preview: local })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = []
  let testingLoss = false
  page.on('pageerror', e => { errors.push(e.message); console.error(e.message) })
  page.on('console', m => {
    if (testingLoss && m.text().includes('THREE.WebGLRenderer: Context Lost')) return
    if (m.type() === 'error' || /INVALID_|context lost/i.test(m.text())) {
      errors.push(m.text())
      console.error(m.location().url, m.text().slice(0, 1800))
    }
  })
  const ready = () => page.waitForFunction(() => window.experience?.ready, null, {timeout:120000})
  const shot = name => page.screenshot({path:dir+'/'+name+'.jpg',quality:88})
  await page.goto(server.resolvedUrls.local[0], { waitUntil:'domcontentloaded', timeout:120000 })
  await ready()
  const metrics = await page.context().newCDPSession(page)
  const memory = async () => {
    await metrics.send('HeapProfiler.collectGarbage')
    const heap = await metrics.send('Runtime.getHeapUsage')
    console.log('memory', Math.round(heap.usedSize/1024), 'KiB', await metrics.send('Memory.getDOMCounters'))
  }
  console.log('startup', await page.evaluate(() => ({
    readyMs: Math.round(performance.now()),
    bytes: performance.getEntriesByType('resource').reduce((n, r) => n + r.encodedBodySize, 0)
  })))
  console.log('GPU', await page.evaluate(() => {
    const gl = window.experience.renderer.instance.getContext()
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    return ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)
  }))
  await page.waitForTimeout(900)
  await shot('home')
  const runs = []
  for (let pass=0; pass<Number(process.env.QA_PASSES ?? 3); pass++) {
    const result = await page.evaluate(async () => {
      const e = window.experience, nav = e.navigation
      const tick = () => new Promise(resolve => requestAnimationFrame(resolve))
      const times = [], cpu = []
      const update = e.update
      e.update = function() {
        const start = performance.now()
        update.call(this)
        cpu.push(performance.now() - start)
      }
      for (const stop of [.5,.7,.8,1,.8,.7,.5,0]) {
        nav.select(stop)
        let prev = await tick()
        while (nav.transitioning) {
          const t = await tick()
          times.push(t-prev)
          prev = t
          if (times.length > 5000) throw Error('Flight stalled')
        }
        if (nav.progress !== stop) throw Error('Missed stop '+stop)
      }
      e.update = update
      cpu.sort((a,b)=>a-b)
      times.sort((a,b)=>a-b)
      const info=e.renderer.instance.info
      return { frames:times.length, fps:1000*times.length/times.reduce((a,b)=>a+b,0), median:times[Math.floor(times.length*.5)],
        p95:times[Math.floor(times.length*.95)], ...info.memory, programs:info.programs.length,
        cpu95:cpu[Math.floor(cpu.length*.95)], over33:times.filter(t=>t>33.34).length, level:e.postProcessing.level }
    })
    console.log('pass',pass+1,result)
    runs.push(result)
    await memory()
  }
  if (runs.length >= 3) {
    for (const key of ['geometries','textures','programs']) {
      assert(runs.at(-1)[key] <= runs[1][key], 'Resource growth after warmup: '+key)
    }
  }
  const arrive = progress => page.waitForFunction(p => {
    const n = window.experience.navigation
    return n.progress === p && !n.transitioning
  }, progress, { timeout: 15000 })
  const go = async p => {
    await page.locator('.world-step').nth([0,.5,.7,.8,1].indexOf(p)).click()
    await arrive(p)
  }
  const drag = async (x,y,dx) => {
    await page.mouse.move(x,y)
    await page.mouse.down()
    await page.mouse.move(x+dx,y,{steps:12})
    await page.mouse.up()
  }
  const dialog = async (opener, selector) => {
    await opener()
    await page.waitForSelector(selector+'[open]')
    const before = await page.evaluate(() => window.experience.navigation.progress)
    await page.mouse.wheel(0,120)
    await page.waitForTimeout(700)
    assert.equal(await page.evaluate(() => window.experience.navigation.progress),before)
    await page.keyboard.press('Escape')
    await page.waitForSelector(selector+'[open]',{state:'detached'})
  }
  await page.mouse.move(620,350)
  for (let i=0;i<4;i++) await page.mouse.wheel(0,2)
  await page.waitForFunction(() => window.experience.navigation.progress > .12)
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => document.body.dataset.world === 'paused')
  await page.waitForTimeout(280)
  console.log('paused', await page.evaluate(() => [document.activeElement.id,window.experience.navigation.resumeTarget]))
  await shot('fracture')
  assert.equal(await page.evaluate(() => document.activeElement.id),'scroll-hint')
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => window.experience.navigation.transitioning)
  await arrive(.5)
  await page.waitForTimeout(650)
  await shot('01')
  await page.mouse.move(640,360)
  await page.waitForFunction(() => window.experience.world.planetCore.inspectLight.value.w > .5)
  await dialog(() => page.mouse.click(640,360),'.explore-dialog')
  await dialog(() => page.locator('#asteroid-hologram .holo-explore').click(),'.explore-dialog')
  await drag(640,360,140)
  await page.mouse.wheel(0,540)
  await page.waitForFunction(() => window.experience.navigation.progress > .54)
  await page.mouse.wheel(0,-480)
  await arrive(.5)
  await go(.7)
  await page.waitForTimeout(600)
  await shot('02')
  await page.mouse.wheel(0,120)
  await page.waitForFunction(() => window.experience.navigation.progress > .72)
  await page.setViewportSize({width:1100,height:650})
  await arrive(.8)
  await page.waitForTimeout(650)
  await shot('03')
  await dialog(() => page.locator('#contact-open').click(),'#contact-dialog')
  await go(1)
  await page.waitForTimeout(650)
  await shot('socials')
  await drag(550,325,148)
  assert(Math.abs(await page.evaluate(() => window.experience.world.instagram.logoYaw)) > .1)
  console.log('PASS desktop interactions')
  // Scrub via the same sampler used by navigation, after timing real flights.
  for (const [p,name] of [[.983,'fold'],[.881,'overhead'],[.755,'pass-02'],[.61,'pass-01'],[.182,'burst']]) {
    await page.evaluate(t => window.experience.navigation.select(t,true),p)
    await arrive(p)
    await shot(name)
  }
  await page.reload()
  await page.locator('#skip-intro').click()
  await ready()
  await page.setViewportSize({width:390,height:844})
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1})
  const swipe = async (dx,dy) => {
    for (let i=0;i<=8;i++) await cdp.send('Input.dispatchTouchEvent',{
      type:i?'touchMove':'touchStart', touchPoints:[{x:190+dx*i/8,y:420+dy*i/8}]
    })
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  }
  await swipe(0,-160)
  await arrive(.5)
  await page.waitForTimeout(650)
  await shot('portrait')
  await swipe(110,0)
  assert(await page.evaluate(() => window.experience.navigation.inspecting))
  await swipe(0,-140)
  await arrive(.7)
  await page.setViewportSize({width:844,height:390})
  await page.waitForTimeout(700)
  await shot('landscape')
  await page.emulateMedia({reducedMotion:'reduce'})
  for (const p of [.8,1,0]) await go(p)
  assert.equal(await page.evaluate(() => window.experience.camera.instance.fov),45)
  const levels = await page.evaluate(() => {
    const e = window.experience, fx = e.postProcessing
    const old = e.time.delta, sequence = []
    // Feed synthetic frame intervals to the controller only, outside timing.
    for (const dt of [32,11]) {
      e.time.delta = dt
      for (let i=0;i<90*20;i++) {
        const prev = fx.level
        fx.adaptQuality()
        if (fx.level !== prev) sequence.push(fx.level)
      }
    }
    e.time.delta = old
    return sequence
  })
  console.log('Quality transitions',levels)
  assert(levels.includes(2) && levels.at(-1)===0)
  console.log('PASS reload, skip, touch, resize, reduced motion')
  testingLoss = true
  await page.evaluate(async () => {
    const e = window.experience, gl = e.renderer.instance.getContext()
    const ext = gl.getExtension('WEBGL_lose_context')
    if (!ext) throw Error('WEBGL_lose_context unavailable')
    const once = type => new Promise((resolve,reject) => {
      const timer = setTimeout(() => reject(Error(type+' timeout')),8000)
      e.canvas.addEventListener(type, () => { clearTimeout(timer); resolve() }, {once:true})
    })
    const lost = once('webglcontextlost')
    ext.loseContext()
    await lost
    const elapsed = e.time.elapsed
    await new Promise(resolve => setTimeout(resolve,250))
    if (!e.time.paused || elapsed !== e.time.elapsed) throw Error('clock running during context loss')
    const restored = once('webglcontextrestored')
    ext.restoreContext()
    await restored
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    if (e.time.paused || elapsed === e.time.elapsed || gl.getError() !== gl.NO_ERROR) throw Error('restore failed')
  })
  testingLoss = false
  await go(1)
  await shot('restored')
  await page.evaluate(async () => {
    const e = window.experience
    e.destroy()
    const elapsed = e.time.elapsed
    await new Promise(resolve => setTimeout(resolve,120))
    if (window.experience || e.time.elapsed !== elapsed) throw Error('scene still running after destroy')
  })
  console.log('PASS context recovery and teardown')
  assert.deepEqual(errors,[])
} finally {
  await browser.close()
  await server?.close()
  await api?.cleanup()
}
