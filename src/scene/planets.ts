import { Group, Mesh, SphereGeometry, TorusGeometry, MeshBasicMaterial } from 'three';
import { projects } from '../config/projects';
import { createWaveMaterial } from '../effects/waves';
export function createPlanets(mobile: boolean) {
  const geometry = new SphereGeometry(1, mobile ? 64 : 112, mobile ? 40 : 72);
  return projects.map((project, index) => {
    const group = new Group(); group.position.set(...project.position);
    const waves = createWaveMaterial(project.color);
    const mesh = new Mesh(geometry, waves.material);
    mesh.scale.setScalar(project.radius); mesh.userData.projectIndex = index;
    const ring = new Mesh(new TorusGeometry(project.radius * 1.22, .009, 8, 160), new MeshBasicMaterial({ color: project.color, transparent: true, opacity: .38 }));
    ring.rotation.set(1.12, .3, -.35);
    group.add(mesh, ring);
    return { group, mesh, ring, waves, project, phase: index * 2, orbitAngle: 0 };
  });
}

