import ExplorePanel from './UI/ExplorePanel.js'
import ContactPanel from './UI/ContactPanel.js'
import Experience from './Experience/Experience.js'
import ArrivalLoader from './UI/ArrivalLoader.js'
import { checkBackendHealth } from './services/api.js'

checkBackendHealth()


// Instantiate WebGL Experience Engine
const canvas = document.querySelector('#webgl')
let experience
const arrival = new ArrivalLoader(
  () => experience.intro.start(),
  report => experience.intro.prepareHomeFrame(report),
)
try {
  arrival.manager.itemStart('procedural-scene')
  experience = new Experience(canvas, arrival.manager)
  experience.explorePanel = new ExplorePanel(experience)
  experience.contactPanel = new ContactPanel(experience, document.querySelector('#contact-open'))
  arrival.manager.itemEnd('procedural-scene')
} catch (error) {
  console.error('Unable to initialize scene:', error)
  arrival.fail('3D UNAVAILABLE — PLEASE RETRY')
}


const brand = document.querySelector('#home-brand')
const returnHome = () => experience?.navigation.select(0)
brand.addEventListener('click', returnHome)

if (import.meta.hot) import.meta.hot.dispose(() => {
  brand.removeEventListener('click', returnHome)
  arrival.destroy()
  experience?.destroy()
})
