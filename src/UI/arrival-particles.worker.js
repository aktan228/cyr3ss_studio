// One unit is the width of the C3 mark. Project the same extruded surface
// used by SOCIALS into a small additive light buffer, without another GL context.
const { sin, cos, exp, PI } = Math
let ctx, points, frame, pixels32, halo, haloCtx, unit, started, lastPaint
let progress = 0, target = 0, hidden = false, reduced = false, leaving = null
let pending = null

function ease(value) {
  const t = Math.max(0, Math.min(1, value))
  return t * t * (3 - 2 * t)
}

function plot(x, y, intensity, blue) {
  const px = x * unit + frame.width / 2
  const py = y * unit + frame.height / 2
  if (px < 0 || py < 0 || px >= frame.width - 1 || py >= frame.height - 1) return
  const ix = px | 0, iy = py | 0
  const fx = px - ix, fy = py - iy
  const i = (iy * frame.width + ix) * 4
  const next = i + frame.width * 4
  const r = intensity * (.77 - .64*blue)
  const g = intensity * (.89 - .36*blue)
  const b = intensity * (1 + .16*blue)
  // Subpixel coverage keeps individual grains stable during slow rotation.
  add(i, r, g, b, (1-fx)*(1-fy))
  add(i+4, r, g, b, fx*(1-fy))
  add(next, r, g, b, (1-fx)*fy)
  add(next+4, r, g, b, fx*fy)
}

function add(index, r, g, b, coverage) {
  const pixels = frame.data
  pixels[index] += r * coverage
  pixels[index+1] += g * coverage
  pixels[index+2] += b * coverage
}

function paint(now) {
  pending = null
  if (hidden) return
  const dt = Math.min(.1, (now - lastPaint) / 1000)
  if (!reduced && dt < .012) {
    pending = requestAnimationFrame(paint)
    return
  }
  lastPaint = now
  const time = reduced || started === undefined ? 0 : (now - started) / 1000
  progress += (target - progress) * (1 - exp(-dt * 10))
  const exit = leaving === null || reduced ? 0 : ease((now - leaving) / 550)
  const settle = reduced ? 1 : ease((progress - .75) / .25)
  const turn = ease(time / .84) * (1 - settle)
  const yaw = .66 * sin(time * 1.27) * turn
  const pitch = -.19 * turn
  const cy = cos(yaw), sy = sin(yaw), cx = cos(pitch), sx = sin(pitch)
  const {positions, normals, seeds, glyphs} = points
  const gain = Math.min(2.45, Math.max(.55, unit / Math.sqrt(seeds.length) * .48))
  const sweep = reduced ? -2 : (time % 3.2) * 1.08 - 1.05
  pixels32.fill(0xff000000)

  for (let i = 0; i < seeds.length; i++) {
    const j = i * 3
    const seed = seeds[i], phase = seeds[(i+1) % seeds.length]
    const x = positions[j] / 2.68, y = positions[j+1] / 2.68, z = positions[j+2] / 2.68
    const depth = z*cy - x*sy
    const perspective = 3.2 / (3.2 - depth*cx - y*sx)
    const px = (x*cy + z*sy) * perspective
    const py = (depth*sx - y*cx) * perspective
    const front = normals[j+2]*cy - normals[j]*sy
    const light = .26 + .64*Math.max(0, front) + .22*Math.max(0, normals[j+1])
    // The interior is legible from frame one. A looser outer layer flows
    // down curved paths into the edges as real asset progress advances.
    const loose = reduced ? 0 : ease((seed - .57 - .43*progress) * 4)
    const spread = loose * (.23 + .77*phase)
    const phaseAngle = phase * 2*PI + time * (.45 + seed)
    const dx = spread * cos(phaseAngle)
    const dy = spread * sin(phaseAngle)
    const rush = exit * (.4 + 2.6*phase)
    const tx = px * (1 + rush) + dx - py * rush * .25
    const ty = py * (1 + rush) + dy * .48 - dx * .24 + px * rush * .25
    const shine = 1 - ease(Math.abs(px - py*.18 - sweep) * 6)
    const value = (130 + 210*phase) * gain * light * (1 - loose*.76)
    plot(tx, ty, value * (1 + shine*.85), glyphs[i] * (1 - .32*shine))
  }

  // Fine, oblique orbital dust around the silhouette.
  for (let i = 0; i < 1300; i++) {
    const seed = seeds[i], phase = seeds[i+1300]
    const angle = phase * 2*PI + time * (.09 + .05*seed)
    const radius = (.54 + seed * .78) * (1 + exit)
    const x = cos(angle)*radius
    const y = sin(angle)*radius*.24 - x*.24 + (seeds[i+2600]-.5)*seed*.59
    const intensity = (1-seed) * (.32 + .68*seeds[i+3900])
    plot(x, y, 200*gain*intensity, i%3 ? 1 : 0)
  }

  ctx.putImageData(frame, 0, 0)
  haloCtx.drawImage(ctx.canvas, 0, 0, halo.width, halo.height)
  ctx.globalCompositeOperation = 'lighter'
  ctx.globalAlpha = .58
  ctx.drawImage(halo, 0, 0, frame.width, frame.height)
  ctx.globalAlpha = 1
  if (started === undefined) self.postMessage('ready')
  else if (!reduced) pending = requestAnimationFrame(paint)
}

self.onmessage = ({data}) => {
  if (data.surface) {
    points = data.points
    data.surface.width = Math.max(480, data.width)
    unit = data.surface.width / 3
    data.surface.height = Math.round(unit * 1.75)
    ctx = data.surface.getContext('2d', {alpha: false})
    frame = ctx.createImageData(data.surface.width, data.surface.height)
    pixels32 = new Uint32Array(frame.data.buffer)
    halo = new OffscreenCanvas(Math.round(frame.width / 8), Math.round(frame.height / 8))
    haloCtx = halo.getContext('2d', {alpha: false})
    haloCtx.imageSmoothingQuality = 'high'
    lastPaint = performance.now() - 16
  }
  if (data.start && started === undefined) {
    started = performance.now()
    if (!hidden && !reduced) pending = requestAnimationFrame(paint)
  }
  if (data.progress !== undefined) target = data.progress
  if (data.leaving) leaving = performance.now()
  if (data.hidden !== undefined) {
    hidden = data.hidden
    reduced = data.reduced
    if (pending !== null) cancelAnimationFrame(pending)
    paint(performance.now())
  }
}
