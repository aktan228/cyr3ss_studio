import './ui/loading-screen.css';
import { renderLoading, setLoadingProgress } from './ui/loading-screen';

document.querySelector<HTMLDivElement>('#app')!.innerHTML = renderLoading();

// Standalone visual preview; asset loading will use the same progress API.
// Hold at 100% while the next scene is still being developed.
const fixedProgress = new URLSearchParams(location.search).get('progress');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
let frame = 0;
if (fixedProgress !== null && Number.isFinite(Number(fixedProgress))) {
  setLoadingProgress(Number(fixedProgress));
} else if (reducedMotion) {
  setLoadingProgress(100);
} else {
  const start = performance.now();
  const animate = (now: number) => {
    const fraction = Math.min((now - start) / 3600, 1);
    setLoadingProgress(fraction * 100);
    if (fraction < 1) frame = requestAnimationFrame(animate);
  };
  frame = requestAnimationFrame(animate);
}
if (import.meta.hot) import.meta.hot.dispose(() => cancelAnimationFrame(frame));
