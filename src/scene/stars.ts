import { BufferGeometry, Float32BufferAttribute, Points, PointsMaterial } from 'three';
export function createStars(mobile: boolean) {
  let seed = 73;
  const random = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const positions: number[] = [];
  for (let i = 0; i < (mobile ? 420 : 900); i++) positions.push((random()-.5)*85, (random()-.5)*65-6, -8-random()*45);
  const geometry = new BufferGeometry(); geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  return new Points(geometry, new PointsMaterial({ color: '#bacdec', size: .035, transparent: true, opacity: .65, sizeAttenuation: true, depthWrite: false }));
}

