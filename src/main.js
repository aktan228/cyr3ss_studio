import Experience from './Experience/Experience.js'
import ArrivalLoader from './UI/ArrivalLoader.js'

// Instantiate WebGL Experience Engine
const canvas = document.querySelector('#webgl')
const credits = document.querySelector('.scene-credits')
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && credits.open) {
    credits.open = false
    credits.querySelector('summary').focus()
  }
})
let experience
const arrival = new ArrivalLoader(() => { experience.intro.start() })
try {
  arrival.manager.itemStart('procedural-scene')
  experience = new Experience(canvas, arrival.manager)
  arrival.manager.itemEnd('procedural-scene')
} catch (error) {
  console.error('Unable to initialize scene:', error)
  arrival.fail('3D UNAVAILABLE — PLEASE RETRY')
}


// Keep the header action independent of the canvas drag controls.
document.querySelector('#home-brand').addEventListener('click', () => {
  if (!experience?.ready) return
  if (experience.navigation.targetProgress > 0 || experience.navigation.progress > 0) {
    experience.navigation.select(0)
    return
  }
  if (experience.navigation.transitioning) return
  const camera = experience.camera
  camera.isDragging = false
  camera.angularVelocity = { x: 0, y: 0 }
  camera.orbitQuaternion.copy(camera.homeQuaternion)
  experience.intro.fitCamera()
})
