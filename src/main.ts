import './ui/loading-screen.css';
import './ui/empty-menu.css';
import { renderLoading, setLoadingProgress, finishLoading } from './ui/loading-screen';
import { renderEmptyMenu, showEmptyMenu } from './ui/empty-menu';

document.querySelector<HTMLDivElement>('#app')!.innerHTML = renderEmptyMenu() + renderLoading();

// Standalone visual preview; asset loading will use the same progress API.
const params = new URLSearchParams(location.search);
const fixedProgress = params.get('progress');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
let frame = 0;
const revealMenu = () => { finishLoading(); showEmptyMenu(); };
if (params.get('view') === 'menu') {
  revealMenu();
} else if (fixedProgress !== null && Number.isFinite(Number(fixedProgress))) {
  setLoadingProgress(Number(fixedProgress));
  if (Number(fixedProgress) >= 100) revealMenu();
} else if (reducedMotion) {
  revealMenu();
} else {
  const start = performance.now();
  const animate = (now: number) => {
    const fraction = Math.min((now - start) / 3600, 1);
    setLoadingProgress(fraction * 100);
    if (fraction < 1) frame = requestAnimationFrame(animate);
    else revealMenu();
  };
  frame = requestAnimationFrame(animate);
}
if (import.meta.hot) import.meta.hot.dispose(() => cancelAnimationFrame(frame));
