import { Color, ShaderMaterial, Vector3, Vector4 } from 'three';
import vertexShader from './shaders/planet.vert.glsl?raw';
import fragmentShader from './shaders/planet.frag.glsl?raw';
export function createWaveMaterial(color: string) {
  const hits = Array.from({ length: 8 }, () => new Vector4(0, 1, 0, -100));
  const material = new ShaderMaterial({
    vertexShader, fragmentShader, transparent: true,
    uniforms: { uTime: { value: 0 }, uHits: { value: hits }, uColor: { value: new Color(color) }, uReveal: { value: 0 }, uHover: { value: 0 } },
  });
  let cursor = 0, lastTime = -1;
  const previous = new Vector3(10, 10, 10);
  return {
    material,
    hit(point: Vector3, time: number, force = false) {
      const direction = point.clone().normalize();
      if (!force && (time - lastTime < .065 || direction.distanceTo(previous) < .025)) return;
      hits[cursor].set(direction.x, direction.y, direction.z, time);
      cursor = (cursor + 1) % hits.length; lastTime = time; previous.copy(direction);
    },
  };
}

