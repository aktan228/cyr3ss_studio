import { Vector2 } from 'three';
export function createPointer(canvas: HTMLCanvasElement, onTap: () => void) {
  const position = new Vector2(10,10);
  let blocked = false, downX = 0, downY = 0, downAt = 0;
  const move = (e: PointerEvent) => {
    position.set(e.clientX/innerWidth*2-1,-e.clientY/innerHeight*2+1);
    blocked = !!(e.target instanceof Element && e.target.closest('button,a,dialog,.project-copy'));
  };
  const down = (e: PointerEvent) => { move(e); downX=e.clientX;downY=e.clientY;downAt=performance.now(); };
  const up = (e: PointerEvent) => {
    move(e);
    if(!blocked && Math.hypot(e.clientX-downX,e.clientY-downY)<12 && performance.now()-downAt<500) onTap();
  };
  const leave = () => position.set(10,10);
  window.addEventListener('pointermove',move,{passive:true});
  canvas.addEventListener('pointerdown',down,{passive:true});
  window.addEventListener('pointerup',up,{passive:true});
  document.documentElement.addEventListener('pointerleave',leave);
  return {position,get blocked(){return blocked;},destroy(){
    window.removeEventListener('pointermove',move);canvas.removeEventListener('pointerdown',down);
    window.removeEventListener('pointerup',up);document.documentElement.removeEventListener('pointerleave',leave);
  }};
}

