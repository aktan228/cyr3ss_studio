import { AdditiveBlending, AmbientLight, Box3, BufferAttribute, BufferGeometry, Color, DirectionalLight, Group, Material, Mesh, PerspectiveCamera, Points, Scene, ShaderMaterial, Texture, Vector3, WebGLRenderer } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshSurfaceSampler } from 'three/addons/math/MeshSurfaceSampler.js';

export async function createHomeAssembly(host: HTMLElement, progress: (value: number) => void, onError: (message: string) => void) {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  renderer.setClearColor(0x000000, 0);
  renderer.domElement.className = 'home-canvas';
  renderer.domElement.tabIndex = 0;
  renderer.domElement.setAttribute('aria-label', 'Home planet. Drag or use arrow keys to rotate.');
  host.prepend(renderer.domElement);
  const scene = new Scene();
  const camera = new PerspectiveCamera(36, 1, .1, 100);
  camera.position.z = 6.5;
  const world = new Group(); scene.add(world);
  const materials: Material[] = [];
  let model: Group;
  try {
    const gltf = await new GLTFLoader().loadAsync('/models/home-ridges-v3-20261001-234326/Home_Planet_Ridges_V3.glb', e => {
      if (e.total) progress(Math.min(95, e.loaded / e.total * 95));
    });
    model = gltf.scene;
  } catch (error) { renderer.dispose(); renderer.domElement.remove(); throw error; }
  model.rotation.x = Math.PI / 2;
  model.updateMatrixWorld(true);
  const bounds = new Box3().setFromObject(model);
  model.scale.setScalar(2.4 / bounds.getSize(new Vector3()).length() * Math.sqrt(3));
  model.updateMatrixWorld(true);
  model.position.sub(new Box3().setFromObject(model).getCenter(new Vector3()));
  world.add(model); model.updateMatrixWorld(true);
  const meshes: Mesh[] = [];
  model.traverse(object => {
    if (object instanceof Mesh) {
      meshes.push(object);
      const list = Array.isArray(object.material) ? object.material : [object.material];
      list.forEach(m => { materials.push(m); m.transparent = true; m.opacity = 0; });
    }
  });
  scene.add(new AmbientLight(0x9bb7dc, .65));
  const key = new DirectionalLight(0xe4edff, 5); key.position.set(-3, 4, 4); scene.add(key);
  const rim = new DirectionalLight(0x245bff, 4); rim.position.set(3, 1, -2); scene.add(rim);
  const fill = new DirectionalLight(0x799cda, .8); fill.position.set(0, -2, 3); scene.add(fill);
  const count = innerWidth < 600 ? 6500 : 14000;
  const starts = new Float32Array(count * 3), targets = new Float32Array(count * 3), seeds = new Float32Array(count), colors = new Float32Array(count * 3);
  const samplers = meshes.map(mesh => new MeshSurfaceSampler(mesh).build());
  const bodyIndex = meshes.findIndex(mesh => /tectonic/i.test(mesh.name));
  const point = new Vector3();
  let seed = 731;
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const color = new Color();
  for (let i = 0; i < count; i++) {
    starts.set([(random() - .5) * 15, (random() - .5) * 10, (random() - .5) * 5], i * 3);
    const index = random() < .94 && bodyIndex >= 0 ? bodyIndex : Math.floor(random() * meshes.length);
    samplers[index].sample(point); point.applyMatrix4(meshes[index].matrixWorld); targets.set(point.toArray(), i * 3);
    seeds[i] = random();
    color.set(random() < .12 ? '#83aaff' : '#e0eaff'); colors.set(color.toArray(), i * 3);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(starts, 3));
  geometry.setAttribute('aTarget', new BufferAttribute(targets, 3));
  geometry.setAttribute('aSeed', new BufferAttribute(seeds, 1));
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  const particleMaterial = new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, vertexColors: true,
    uniforms: { uTime: { value: 0 }, uOpacity: { value: 1 }, uPixelRatio: { value: 1 } },
    vertexShader: `attribute vec3 aTarget; attribute float aSeed; uniform float uTime; uniform float uPixelRatio; varying vec3 vColor; varying float vSeed;
      void main(){
        float gather=smoothstep(.6,3.8,uTime); float form=smoothstep(3.5,6.0,uTime);
        float angle=aSeed*31.4159+uTime*.35*(1.-form); float radius=.12+pow(aSeed,.65)*2.0;
        vec3 spiral=vec3(cos(angle)*radius,sin(angle)*radius*.72,sin(aSeed*87.0)*.48);
        vec3 p=mix(position,spiral,gather); p=mix(p,aTarget,form);
        vec4 mv=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp((1.3+pow(aSeed,12.)*6.)*uPixelRatio*6./-mv.z,1.,14.);
        vColor=color; vSeed=aSeed;
      }`,
    fragmentShader: `uniform float uTime; uniform float uOpacity; varying vec3 vColor; varying float vSeed;
      void main(){float r=length(gl_PointCoord-.5)*2.; if(r>1.)discard;
        float glow=exp(-r*r*6.)*.55+exp(-r*r*35.)*.7;
        float flicker=.78+.22*sin(uTime*2.+vSeed*130.);
        gl_FragColor=vec4(vColor,glow*flicker*uOpacity);}`,
  });
  const particles = new Points(geometry, particleMaterial); particles.frustumCulled = false; world.add(particles);
  let frame = 0, elapsed = 0, previous = 0, started = false, destroyed = false, contextLost = false;
  let dragging = false, lastX = 0, lastY = 0, turnX = 0, turnY = 0;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (x: number) => Math.max(0, Math.min(1, x));
  function draw(now: number) {
    if (destroyed || contextLost) return;
    elapsed += Math.min((now - previous) / 1000, .05); previous = now;
    const time = motion.matches ? 8 : elapsed;
    particleMaterial.uniforms.uTime.value = time;
    const reveal = clamp((time - 5.2) / 1.6);
    materials.forEach(m => { m.opacity = reveal; if (reveal === 1 && m.transparent) { m.transparent = false; m.needsUpdate = true; } });
    model.visible = reveal > 0;
    particleMaterial.uniforms.uOpacity.value = 1 - clamp((time - 5.8) / 1.2);
    particles.visible = time < 7;
    world.rotation.set(turnX, turnY, 0);
    const label = document.querySelector('#home-phase');
    if (label) label.textContent = time < 3.5 ? '01 / FIRST LIGHT' : time < 7 ? '01 / ASSEMBLY' : '01 / HOME PLANET';
    host.classList.toggle('planet-ready', time >= 7);
    renderer.render(scene, camera);
    frame = requestAnimationFrame(draw);
  }
  const resize = () => {
    const ratio = Math.min(devicePixelRatio, 1.75); renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.position.z = camera.aspect < 1 ? 6.5 / camera.aspect * .85 : 6.5;
    camera.updateProjectionMatrix(); particleMaterial.uniforms.uPixelRatio.value = ratio;
  };
  const down = (e: PointerEvent) => { if (elapsed < 7 && !motion.matches) return; dragging = true; lastX = e.clientX; lastY = e.clientY; renderer.domElement.setPointerCapture(e.pointerId); };
  const move = (e: PointerEvent) => { if (!dragging) return; turnY += (e.clientX - lastX) * .005; turnX = Math.max(-.8, Math.min(.8, turnX + (e.clientY - lastY) * .005)); lastX = e.clientX; lastY = e.clientY; };
  const up = () => { dragging = false; };
  const keyboard = (e: KeyboardEvent) => { if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)) return; e.preventDefault(); if (e.key === 'ArrowLeft') turnY -= .12; if (e.key === 'ArrowRight') turnY += .12; if (e.key === 'ArrowUp') turnX = Math.max(-.8, turnX-.12); if (e.key === 'ArrowDown') turnX = Math.min(.8, turnX+.12); };
  const visibility = () => { cancelAnimationFrame(frame); if (started && !document.hidden && !destroyed && !contextLost) { previous = performance.now(); frame = requestAnimationFrame(draw); } };
  const lost = (e: Event) => { e.preventDefault(); contextLost = true; cancelAnimationFrame(frame); onError('The 3D view was paused. Reload to restore the planet.'); };
  const canvas = renderer.domElement;
  canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('keydown', keyboard);
  canvas.addEventListener('webglcontextlost', lost);
  window.addEventListener('resize', resize); document.addEventListener('visibilitychange', visibility);
  resize(); progress(100);
  return {
    start() { if (started || destroyed) return; started = true; previous = performance.now(); if (!document.hidden) frame = requestAnimationFrame(draw); },
    destroy() {
      destroyed = true; cancelAnimationFrame(frame); window.removeEventListener('resize', resize); document.removeEventListener('visibilitychange', visibility);
      canvas.removeEventListener('pointerdown', down); canvas.removeEventListener('pointermove', move); canvas.removeEventListener('pointerup', up); canvas.removeEventListener('pointercancel', up); canvas.removeEventListener('keydown', keyboard);
      canvas.removeEventListener('webglcontextlost', lost);
      const textures = new Set<Texture>(); materials.forEach(m => { Object.values(m).forEach(v => { if (v instanceof Texture) textures.add(v); }); m.dispose(); });
      textures.forEach(t => t.dispose()); meshes.forEach(m => m.geometry.dispose()); geometry.dispose(); particleMaterial.dispose(); renderer.dispose(); canvas.remove();
    },
  };
}
