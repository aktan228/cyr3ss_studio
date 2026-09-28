import { PerspectiveCamera, Vector3, MathUtils } from 'three';
import { projects } from '../config/projects';
import { state } from '../core/state';
const position = new Vector3();
const target = new Vector3();
const frames = [new Vector3(0, 0, 0), ...projects.map(p => new Vector3(...p.position)), new Vector3(0, -12, 0)];
export function updateCamera(camera: PerspectiveCamera, progress: number, mobile: boolean) {
  const p = state.reducedMotion ? Math.round(progress) : progress;
  const a = Math.min(Math.floor(p), frames.length - 1);
  const b = Math.min(a + 1, frames.length - 1);
  const t = MathUtils.smoothstep(p - a, 0, 1);
  const get = (index: number) => {
    const center = frames[index].clone();
    if (index === 0) return { position: new Vector3(mobile ? 0 : -.4, .35, mobile ? Math.max(23,11/(2*Math.tan(Math.PI/9)*camera.aspect)) : 13.2), target: new Vector3(0, 0, 0) };
    if (index === 4) return { position: center.clone().add(new Vector3(0, mobile ? 1.45 : .2, mobile ? 10.5 : 8)), target: center.clone().add(new Vector3(mobile ? 0 : -1.65, mobile ? 1.45 : 0, 0)) };
    return { position: center.clone().add(new Vector3(.2, .35, mobile ? 6.9 : 5.8)), target: center.clone().add(new Vector3(mobile ? 0 : -1.6, mobile ? -.7 : .05, 0)) };
  };
  const first = get(a), next = get(b);
  position.copy(first.position).lerp(next.position, t);
  target.copy(first.target).lerp(next.target, t);
  camera.position.copy(position); camera.lookAt(target);
}

