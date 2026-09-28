import { Box3, Group, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
const loader = new GLTFLoader();
export async function loadModel(url: string, size: number, rotationX: number) {
  const response = await fetch(url, { signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error(`Model unavailable: ${url}`);
  const gltf = await loader.parseAsync(await response.arrayBuffer(), '/models/');
  const model = gltf.scene;
  model.rotation.x = rotationX;
  model.updateMatrixWorld(true);
  const box = new Box3().setFromObject(model);
  const dimensions = box.getSize(new Vector3());
  const factor = size / Math.max(dimensions.x, dimensions.y, dimensions.z);
  model.scale.setScalar(factor);
  model.updateMatrixWorld(true);
  const center = new Box3().setFromObject(model).getCenter(new Vector3());
  model.position.sub(center);
  const group = new Group(); group.add(model); return group;
}

