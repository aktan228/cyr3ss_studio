import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { projects } from '../config/projects';
import { state } from '../core/state';
gsap.registerPlugin(ScrollTrigger);

export function createJourney(onChange: () => void) {
  const chapters = [...document.querySelectorAll<HTMLElement>('.chapter')];
  const nav = [...document.querySelectorAll<HTMLButtonElement>('[data-chapter]')];
  let tween: gsap.core.Tween | undefined;
  const driver = { value: 0 };
  function update() {
    state.progress = driver.value;
    state.transitionProgress = driver.value % 1;
    state.chapter = Math.round(driver.value);
    state.activeScene = state.chapter === 0 ? 'overview' : state.chapter === chapters.length - 1 ? 'contact' : 'project';
    state.selectedProjectId = projects[state.chapter - 1]?.id ?? null;
    chapters.forEach((el, i) => {
      const content = el.querySelector<HTMLElement>('.chapter-content')!;
      const active = i === state.chapter;
      el.classList.toggle('is-active', active);
      content.inert = !active;
      content.setAttribute('aria-hidden', String(!active));
    });
    nav.forEach(el => {
      const active = Number(el.dataset.chapter) === state.chapter;
      el.setAttribute('aria-current', active ? 'step' : 'false');
    });
    document.querySelector<HTMLElement>('#progress-line')!.style.transform = `scaleY(${driver.value / (chapters.length - 1)})`;
    document.querySelector('#chapter-counter')!.textContent = `${String(state.chapter + 1).padStart(2, '0')} / 05`;
    onChange();
  }
  const animation = gsap.to(driver, {
    value: chapters.length - 1, ease: 'none',
    scrollTrigger: { trigger: '#journey', start: 'top top', end: 'bottom bottom', scrub: true, onUpdate: update, invalidateOnRefresh: true },
  });
  function go(index: number) {
    tween?.kill();
    const top = chapters[Math.max(0, Math.min(index, chapters.length - 1))].offsetTop;
    if (state.reducedMotion) window.scrollTo(0, top);
    else {
      const scroll = { y: window.scrollY };
      tween = gsap.to(scroll, { y: top, duration: 1.25, ease: 'power3.inOut', onUpdate: () => window.scrollTo(0, scroll.y) });
    }
  }
  const handlers = nav.map(el => {
    const fn = () => go(Number(el.dataset.chapter));
    el.addEventListener('click', fn); return () => el.removeEventListener('click', fn);
  });
  const cancel = () => tween?.kill();
  window.addEventListener('wheel', cancel, { passive: true });
  window.addEventListener('touchstart', cancel, { passive: true });
  const keyboard = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLElement && e.target.closest('dialog,input,textarea,select')) return;
    if (e.key === 'Escape') go(0);
  };
  window.addEventListener('keydown', keyboard);
  update();
  return { go, destroy() { animation.scrollTrigger?.kill(); animation.kill(); tween?.kill(); handlers.forEach(fn => fn()); window.removeEventListener('wheel', cancel); window.removeEventListener('touchstart', cancel); window.removeEventListener('keydown', keyboard); } };
}

