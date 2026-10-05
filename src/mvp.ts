import './styles.css';
import { socials } from './config/socials';
import { state } from './core/state';
import { renderNavigation } from './ui/navigation';
import { renderProjects, setupProjectDialog } from './ui/project-panel';
import { renderLoading, reportScene, finishLoading } from './ui/loading-screen';
import { createJourney } from './navigation/journey';

const app=document.querySelector<HTMLDivElement>('#app')!;
app.innerHTML=`
  <div class="ambient" aria-hidden="true"></div><canvas id="universe" aria-label="Interactive CYR3S universe. Use the navigation buttons to visit projects and contact." role="img"></canvas>
  <div class="vignette" aria-hidden="true"></div>
  ${renderNavigation()}${renderLoading()}
  <main id="journey" tabindex="-1">
    <section class="chapter is-active" id="overview" aria-label="Our universe"><div class="chapter-content">
      <div class="hero-copy"><p class="eyebrow"><span class="live-dot"></span> A CREATIVE & TECHNOLOGY STUDIO</p>
      <h1>Ideas beyond<br>the ordinary<span class="period">.</span></h1>
      <p class="hero-description">We connect intelligence, design and automation<br class="desktop-break"> to build what comes next.</p></div>
      <div class="hero-bottom"><p>ONE STUDIO.<br><span>A UNIVERSE OF POSSIBILITIES.</span></p><button class="enter-button" data-chapter="1"><span class="arrow-circle">↓</span> Scroll to explore</button><p class="coordinates">AI &nbsp;/&nbsp; DIGITAL PRODUCTS<br>AUTOMATION &nbsp;/&nbsp; CYR3S</p></div>
    </div></section>
    ${renderProjects()}
    <section class="chapter" id="contact" aria-label="Contact"><div class="chapter-content">
      <div class="contact-copy"><p class="eyebrow"><span>04 /</span> THE NEXT CONNECTION</p><h2>Good things<br>start with<br><em>a hello.</em></h2>
      <p class="description">Have an idea in your orbit?<br>Let's bring it into the world.</p><a class="text-link" href="${socials[0].url}" target="_blank" rel="noopener noreferrer">Say hello on Instagram <span>↗</span></a></div>
      <a class="social-label" href="${socials[0].url}" target="_blank" rel="noopener noreferrer"><span class="live-dot"></span> @cyr3s_com ↗</a>
      <div class="chapter-foot"><span>AI · DIGITAL PRODUCTS · AUTOMATION</span><button data-chapter="0">Back to the universe ↑</button></div>
    </div></section>
  </main>
  <dialog id="case-dialog" aria-labelledby="dialog-title" aria-describedby="dialog-description"><div class="dialog-inner"><button id="close-dialog" aria-label="Close concept">Close ×</button><p class="eyebrow">DESIGN EXPLORATION / PROTOTYPE</p><h2 id="dialog-title"></h2><p id="dialog-description"></p><div id="dialog-preview" class="product-window"></div><a href="${socials[0].url}" target="_blank" rel="noopener noreferrer" class="text-link">Discuss a similar idea ↗</a></div></dialog>
`;

const motionQuery=matchMedia('(prefers-reduced-motion: reduce)');
const toggle=document.querySelector<HTMLButtonElement>('#motion-toggle')!;
function syncMotion() {
  document.body.classList.toggle('reduced-motion',state.reducedMotion);
  toggle.textContent=state.reducedMotion?'Motion: off':'Motion: on';
  toggle.setAttribute('aria-pressed',String(state.reducedMotion));
}
syncMotion();
const toggleMotion=()=>{state.reducedMotion=!state.reducedMotion;syncMotion();};
const systemMotion=(e:MediaQueryListEvent)=>{state.reducedMotion=e.matches;syncMotion();};
toggle.addEventListener('click',toggleMotion);motionQuery.addEventListener('change',systemMotion);
const journey=createJourney(()=>{});
const destroyDialog=setupProjectDialog();
let scene: {destroy():void}|undefined;
let disposed=false;
async function start(){
  try {
    const {createScene}=await import('./scene/scene');
    const created=await createScene(document.querySelector('#universe')!,journey.go,reportScene);
    if(disposed)created.destroy();else scene=created;
  } catch(error) {
    console.error('Unable to start 3D scene',error);
    document.body.classList.add('no-webgl');
    reportScene('3D is unavailable on this device. You can still explore every concept and contact us using the navigation.');
  } finally { finishLoading(); }
}
void start();
if(import.meta.hot)import.meta.hot.dispose(()=>{
  disposed=true;scene?.destroy();journey.destroy();destroyDialog();
  toggle.removeEventListener('click',toggleMotion);motionQuery.removeEventListener('change',systemMotion);
});

