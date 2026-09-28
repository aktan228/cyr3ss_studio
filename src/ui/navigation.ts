import { projects } from '../config/projects';
export function renderNavigation() {
  return `<a class="skip-link" href="#journey">Skip to content</a>
  <header class="site-header"><button class="wordmark" data-chapter="0" aria-label="CYR3S — return to overview">CYR<span>3</span>S<span class="wordmark-dot">®</span></button>
  <nav aria-label="Main navigation"><button data-chapter="0">Universe</button><button data-chapter="1">Explorations <sup>03</sup></button><button data-chapter="4" class="contact-nav">Let's talk <span>↗</span></button></nav></header>
  <aside class="journey-rail" aria-label="Journey navigation"><div class="rail-track"><i id="progress-line"></i></div>
  ${['Overview',...projects.map(p=>p.title),'Contact'].map((name,i)=>`<button data-chapter="${i}" aria-label="Go to ${name}"><span class="rail-name">${name}</span><span class="rail-dot"></span></button>`).join('')}</aside>
  <div id="world-labels">${projects.map((p,i)=>`<button class="world-label" data-chapter="${i+1}"><span>${p.number}</span> ${p.title} <b>↗</b></button>`).join('')}</div>
  <footer class="site-footer"><span class="footer-brand">INDEPENDENT MINDS. SHARED ORBIT.</span><div><button id="motion-toggle" aria-pressed="false">Motion: on</button><span id="chapter-counter">01 / 05</span></div></footer>`;
}

