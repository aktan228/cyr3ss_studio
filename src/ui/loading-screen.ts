export function renderLoading() {
  return '<div id="load-status" role="status"><span class="load-dot"></span><span id="load-message">Forming the universe</span></div><div id="scene-notice" role="status" hidden></div>';
}
export function reportScene(message:string) {
  const notice=document.querySelector<HTMLElement>('#scene-notice')!;
  notice.textContent=message;notice.hidden=false;
}
export function finishLoading() {
  document.querySelector('#load-status')?.classList.add('loaded');
  document.querySelector('#load-status')?.setAttribute('aria-hidden','true');
}

