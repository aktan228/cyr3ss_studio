export function renderLoading() {
  // Crop the displayed reference to the C3 symbol; keep the source image intact.
  const symbol = (className: string) => `<svg class="${className}" viewBox="12 28 200 132" aria-hidden="true" focusable="false"><image href="/brand/cyr3s-logo.png" width="221" height="221" /></svg>`;
  return `<div id="load-status" class="loading-screen"><div class="loading-content">
    <div class="loading-mark" tabindex="0" role="img" aria-label="CYR3S logo">
      ${symbol('loading-logo')}${symbol('loading-logo-copy loading-cyan')}${symbol('loading-logo-copy loading-red')}
    </div>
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
