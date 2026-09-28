import { Group, Mesh, BoxGeometry, MeshStandardMaterial, TorusGeometry } from 'three';
import { loadModel } from '../core/loading';
import { assets } from '../config/assets';
export async function createSocial() {
  const a = assets.instagram;
  const model = await loadModel(a.url, a.size, a.rotationX);
  model.traverse(object => {
    if(object instanceof Mesh && object.name === 'Instagram_Body' && object.material instanceof MeshStandardMaterial) {
      object.material.color.set('#233658');
      object.material.envMapIntensity = .45;
      object.material.roughness = .3;
    }
  });
  return model;
}
export function fallbackSocial() {
  const group = new Group();
  group.add(new Mesh(new BoxGeometry(2,2,.25), new MeshStandardMaterial({ color: '#1a2540', metalness: .6, roughness: .25 })));
  const lens = new Mesh(new TorusGeometry(.55,.075,12,60), new MeshStandardMaterial({ color: '#ffffff' }));
  lens.position.z = .2; group.add(lens); return group;
}

