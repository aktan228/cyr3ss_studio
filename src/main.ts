import './ui/loading-screen.css';
import './ui/empty-menu.css';
import { renderLoading, setLoadingProgress, finishLoading, reportScene } from './ui/loading-screen';
import { renderEmptyMenu, showEmptyMenu } from './ui/empty-menu';

document.querySelector<HTMLDivElement>('#app')!.innerHTML = renderEmptyMenu() + renderLoading();

// Fixed UI previews do not fetch the planet. The main route loads the actual GLB.
const params = new URLSearchParams(location.search);
const fixedProgress = params.get('progress');
let scene: { start(): void; destroy(): void } | undefined;
let disposed = false;
const revealMenu = () => { finishLoading(); showEmptyMenu(); };
if (params.get('view') === 'menu') {
  revealMenu();
} else if (fixedProgress !== null && Number.isFinite(Number(fixedProgress))) {
  setLoadingProgress(Number(fixedProgress));
  if (Number(fixedProgress) >= 100) revealMenu();
} else {
  void (async () => {
    try {
      const { createHomeAssembly } = await import('./scene/home-assembly');
      const created = await createHomeAssembly(document.querySelector<HTMLElement>('#first-light')!, setLoadingProgress, reportScene);
      if (disposed) { created.destroy(); return; }
      scene = created; revealMenu(); scene.start();
    } catch (error) {
      if (disposed) return;
      console.error('Home planet unavailable', error);
      revealMenu(); reportScene('The 3D planet could not load. Please reload to try again. Contact remains available.');
    }
  })();
}
if (import.meta.hot) import.meta.hot.dispose(() => { disposed = true; scene?.destroy(); });
