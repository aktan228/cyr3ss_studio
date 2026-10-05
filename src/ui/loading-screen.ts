import logo from '../../design/assets/cyr3s-monolith-v1.svg?url';

export function renderLoading() {
  return `<div id="load-status" class="loading-screen"><div class="loading-content">
    <img class="loading-logo" src="${logo}" alt="CYR3S" width="100" height="58" />
    <p class="loading-title">CYR3S.com</p>
    <div class="loading-track" role="progressbar" aria-label="Loading" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span class="loading-fill"></span></div>
    <p class="loading-caption" aria-hidden="true">LOADING <span class="loading-separator">·</span> <span id="load-percentage">0%</span></p>
    <p id="load-message" class="loading-sr-only" role="status">Loading</p>
  </div></div><div id="scene-notice" role="status" hidden></div>`;
}

export function setLoadingProgress(value: number) {
  const progress = Math.round(Math.max(0, Math.min(100, value)));
  const track = document.querySelector<HTMLElement>('.loading-track');
  track?.setAttribute('aria-valuenow', String(progress));
  track?.style.setProperty('--progress', `${progress}%`);
  const text = document.querySelector('#load-percentage');
  if (text) text.textContent = `${progress}%`;
  if (progress === 100) {
    const status = document.querySelector('#load-message');
    if (status) status.textContent = 'Loading complete';
  }
}

export function reportScene(message: string) {
  const notice = document.querySelector<HTMLElement>('#scene-notice');
  if (notice) { notice.textContent = message; notice.hidden = false; }
}

export function finishLoading() {
  setLoadingProgress(100);
  document.querySelector('#load-status')?.classList.add('loaded');
  document.querySelector('#load-status')?.setAttribute('aria-hidden', 'true');
}
