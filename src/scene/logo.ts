import { Group, Mesh, MeshStandardMaterial, TorusGeometry } from 'three';
import { loadModel } from '../core/loading';
import { assets } from '../config/assets';
export async function createLogo() {
  const a = assets.logo;
  const model = await loadModel(a.url, a.size, a.rotationX);
  model.traverse(object => {
    if(object instanceof Mesh && object.name === 'Logo_3' && object.material instanceof MeshStandardMaterial) {
      object.material.color.set('#123bef');
      object.material.metalness = .65;
      object.material.roughness = .24;
      object.material.envMapIntensity = .45;
    }
  });
  return model;
}
export function fallbackLogo() {
  const group = new Group();
  const c = new Mesh(new TorusGeometry(.9, .16, 12, 80, Math.PI*1.6), new MeshStandardMaterial({ color: '#edf5ff', metalness: .5, roughness: .25 }));
  c.rotation.z = Math.PI*.2; c.position.x = -.95; group.add(c);
  const material = new MeshStandardMaterial({ color: '#245bff', metalness: .5, roughness: .25 });
  for (const y of [-.45,.45]) {
    const arc = new Mesh(new TorusGeometry(.47,.14,12,50,Math.PI*1.35), material);
    arc.rotation.z = -Math.PI*.675; arc.position.set(.75,y,0); group.add(arc);
  }
  return group;
}

