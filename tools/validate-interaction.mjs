import assert from 'node:assert/strict'
import { touchAxis, releaseWeight } from '../src/Experience/JourneyInput.js'
import { sampleInstagram, brushLinks } from '../src/Experience/World/InstagramParticles.js'
import ArrivalLoader from '../src/UI/ArrivalLoader.js'

for (const sign of [-1, 1]) {
  assert.equal(touchAxis(7 * sign, 1), null)
  assert.equal(touchAxis(11 * sign, 12), null)
  assert.equal(touchAxis(19, 19 * sign), 'vertical')
  assert.equal(touchAxis(10 * sign, 5), 'horizontal')
  assert.equal(touchAxis(2, 13 * sign), 'vertical')
}
assert.equal(releaseWeight(0), 1)
assert.equal(releaseWeight(92), 0)
for (let i = 1; i <= 110; i++) {
  const difference = releaseWeight(i-1) - releaseWeight(i)
  assert(difference >= 0 && difference < .025)
}

for (const side of [128, 160, 192]) {
  const { positions } = sampleInstagram(side * side)
  const links = brushLinks(positions, side)
  assert.deepEqual(links, brushLinks(positions, side))
  let coupled = 0
  for (let i = 0; i < side * side; i++) {
    for (const channel of [0, 2]) {
      const a = i * 4 + channel
      const j = links[a] + side * links[a+1]
      assert(j < side * side)
      const b = j * 4 + channel
      assert.equal(links[b] + side * links[b+1], i, 'Reciprocal spring')
      if (i === j) continue
      for (let k = 0; k < 3; k++) assert(Math.abs(positions[3*i+k] - positions[3*j+k]) <= 1/16)
      coupled++
    }
  }
  assert(coupled > side * side)
  console.log({side, springs: coupled / 2, bytes: links.byteLength})
}

// Deterministic progress updates without wall-clock sleeps or a page.
const states = new Set(), percentages = []
const meter = {
  style: { setProperty() {} },
  setAttribute(name, value) { if (name === 'aria-valuenow') percentages.push(value) },
}
const retry = { addEventListener() {}, removeEventListener() {}, hidden: true }
const status = {}
const root = {
  classList: { add: state => states.add(state), remove: state => states.delete(state) },
  querySelector: selector => ({ '.arrival-meter': meter, '.arrival-retry': retry, '.arrival-status': status })[selector] ?? {},
}
globalThis.matchMedia = () => ({ matches: true })
globalThis.document = { hidden: false, querySelector: () => root }
let preparations = 0
const loader = new ArrivalLoader(() => assert.fail('Cancelled reveal'), report => {
  preparations++
  for (const fraction of [.25, .5, .8]) report(fraction)
})
try {
  loader.manager.onProgress('a', 1, 2)
  loader.update()
  loader.manager.onProgress('b', 1, 3)
  loader.update()
  await Promise.all([loader.complete(), loader.complete()])
  assert.equal(preparations, 1)
  assert.deepEqual(percentages, [45, 92, 95, 98, 100])
  assert(states.has('is-complete') && states.has('is-preparing'))
  assert.equal(status.textContent, 'LOADING COMPLETE')
} finally {
  loader.destroy()
}
assert.equal(loader.manager.onProgress, undefined)
