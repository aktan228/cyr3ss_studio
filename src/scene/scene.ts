import {
  Scene, WebGLRenderer, PerspectiveCamera, Color, AmbientLight, DirectionalLight, PointLight,
  PMREMGenerator, ACESFilmicToneMapping, Raycaster, Vector3, Group, Mesh, Material,
  BufferGeometry, Line, LineBasicMaterial, MathUtils, Texture,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createLogo, fallbackLogo } from './logo';
import { createSocial, fallbackSocial } from './socials';
import { createPlanets } from './planets';
import { createStars } from './stars';
import { createAssembly } from '../effects/particles';
import { createPointer } from '../core/pointer';
import { updateCamera } from '../navigation/camera';
import { state } from '../core/state';
import { socials } from '../config/socials';

export async function createScene(canvas: HTMLCanvasElement, go: (index:number)=>void, report: (message:string)=>void) {
  const mobile = innerWidth < 760;
  const renderer = new WebGLRenderer({canvas, antialias: !mobile, alpha:true, powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.4 : 1.75));
  renderer.setSize(innerWidth,innerHeight);
  renderer.toneMapping = ACESFilmicToneMapping; renderer.toneMappingExposure = 1.25;
  const scene = new Scene();
  const camera = new PerspectiveCamera(40,innerWidth/innerHeight,.1,160);
  const pmrem = new PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const environment = pmrem.fromScene(room,.04);
  scene.environment = environment.texture;
  room.dispose(); pmrem.dispose();
  scene.add(new AmbientLight('#aec3ff',.8));
  const key = new DirectionalLight('#f1f6ff',4); key.position.set(-4,6,8);scene.add(key);
  const fill = new DirectionalLight('#285eff',3);fill.position.set(6,-2,2);scene.add(fill);
  const rim = new PointLight('#347aff',35,30);rim.position.set(2,3,-3);scene.add(rim);
  const results = await Promise.allSettled([createLogo(),createSocial()]);
  const logo = results[0].status === 'fulfilled' ? results[0].value : fallbackLogo();
  const social = results[1].status === 'fulfilled' ? results[1].value : fallbackSocial();
  if(results.some(result=>result.status==='rejected')) report('A model could not load. A simplified 3D version is shown.');
  logo.position.set(.1,.1,0);logo.rotation.set(-.06,-.18,.04);scene.add(logo);
  social.position.set(0,-12,0);scene.add(social);
  const socialLight = new PointLight('#4285ff',30,10);socialLight.position.set(2,-10,3);scene.add(socialLight);
  const planets = createPlanets(mobile);planets.forEach(p=>scene.add(p.group));
  const stars=createStars(mobile);scene.add(stars);
  const orbitGroup=new Group();scene.add(orbitGroup);
  for(let r=0;r<2;r++){
    const points=Array.from({length:181},(_,i)=>{const a=i/180*Math.PI*2;return new Vector3(Math.cos(a)*(4.5+r*.8),Math.sin(a)*1.5,Math.sin(a)*2-1);});
    const orbit=new Line(new BufferGeometry().setFromPoints(points),new LineBasicMaterial({color:'#4679b8',transparent:true,opacity:.14}));
    orbit.rotation.z=-.25+r*.6;orbitGroup.add(orbit);
  }
  const assembly=createAssembly(logo,mobile);scene.add(assembly);
  const raycaster=new Raycaster();
  let elapsed=0, frame=0, previous=performance.now(), destroyed=false, lost=false, hovered=-1, socialHovered=false;
  const pointer=createPointer(canvas,()=>{
    raycast(true);
    if(hovered>=0 && state.chapter===0)go(hovered+1);
    else if(socialHovered && state.chapter===4)window.open(socials[0].url,'_blank','noopener,noreferrer');
  });
  function raycast(tap=false){
    raycaster.setFromCamera(pointer.position,camera);
    hovered=-1;socialHovered=false;
    if(!pointer.blocked){
      const hit=raycaster.intersectObjects(planets.map(p=>p.mesh),false)[0];
      if(hit){
        hovered=Number(hit.object.userData.projectIndex);
        if(!state.reducedMotion)planets[hovered].waves.hit(hit.object.worldToLocal(hit.point.clone()),elapsed,tap);
      }
      if(state.chapter===4)socialHovered=raycaster.intersectObject(social,true).length>0;
    }
    canvas.style.cursor=hovered>=0 || socialHovered ? 'pointer' : '';
  }
  const labelButtons=[...document.querySelectorAll<HTMLElement>('.world-label')];
  const projection=new Vector3();
  function updateLabels(){
    planets.forEach((p,i)=>{
      projection.copy(p.group.position).add(new Vector3(0,-p.project.radius-.18,0)).project(camera);
      const el=labelButtons[i];
      el.style.left=(projection.x*.5+.5)*innerWidth+'px';
      el.style.top=(-projection.y*.5+.5)*innerHeight+'px';
      el.hidden=state.chapter!==0 || projection.z>1 || Math.abs(projection.x)>1;
    });
  }
  function reveal(object:Group,value:number){
    object.traverse(child=>{
      if(child instanceof Mesh){
        const materials=Array.isArray(child.material)?child.material:[child.material];
        materials.forEach(material=>{material.transparent=value<1;material.opacity=value;});
      }
    });
  }
  function draw(now:number){
    if(destroyed || lost)return;
    const dt=Math.min((now-previous)/1000,.05);previous=now;
    elapsed+=dt;
    const intro=state.reducedMotion?1:Math.min(elapsed/2.4,1);
    const appear=MathUtils.smoothstep(intro,.25,.95);
    assembly.material.uniforms.uProgress.value=intro;
    assembly.visible=intro<1;
    reveal(logo,appear);
    logo.visible=state.progress<.8;
    orbitGroup.visible=state.progress<.8;
    social.visible=state.progress>3.05;
    logo.scale.setScalar(.85+appear*.15);
    const motion=state.reducedMotion?0:elapsed;
    logo.rotation.y=-.18+Math.sin(motion*.22)*.10;
    logo.position.y=.1+Math.sin(motion*.45)*.07;
    social.rotation.set(Math.sin(motion*.45)*.07, -.18+Math.sin(motion*.4)*.12,socialHovered?.025:0);
    social.scale.setScalar((innerWidth<760?.7:1)*(socialHovered?1.035:1));
    planets.forEach((p,i)=>{
      p.group.visible=state.progress<.8 || Math.abs(state.progress-(i+1))<1.05;
      const freedom=1-MathUtils.smoothstep(state.progress,0,.65);
      p.group.position.set(...p.project.position);
      if(!state.reducedMotion && state.chapter===0)p.orbitAngle+=dt*(hovered===i?.0015:.018);
      const angle=state.reducedMotion?0:p.orbitAngle;
      const [x,,z]=p.project.position;
      p.group.position.x+=(x*Math.cos(angle)+z*Math.sin(angle)-x)*freedom;
      p.group.position.z+=(z*Math.cos(angle)-x*Math.sin(angle)-z)*freedom;
      p.group.position.y+=Math.sin(motion*.35+p.phase)*.12*freedom;
      if(!state.reducedMotion && state.chapter===0)p.mesh.rotation.y+=dt*(hovered===i?.005:.035);
      p.waves.material.uniforms.uTime.value=elapsed;
      p.waves.material.uniforms.uReveal.value=appear;
      p.waves.material.uniforms.uHover.value=MathUtils.damp(p.waves.material.uniforms.uHover.value,hovered===i?1:0,5,dt);
      p.ring.material.opacity=appear*.3;
    });
    updateCamera(camera,state.progress,innerWidth<760);
    scene.updateMatrixWorld(true);
    raycast();updateLabels();
    renderer.render(scene,camera);
    if(intro===1)document.body.classList.add('intro-complete');
    frame=requestAnimationFrame(draw);
  }
  const resize=()=>{
    renderer.setPixelRatio(Math.min(devicePixelRatio,innerWidth<760?1.4:1.75));
    renderer.setSize(innerWidth,innerHeight);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
  };
  const visibility=()=>{
    cancelAnimationFrame(frame);
    if(!document.hidden && !destroyed && !lost){previous=performance.now();frame=requestAnimationFrame(draw);}
  };
  const contextLost=(e:Event)=>{e.preventDefault();lost=true;cancelAnimationFrame(frame);document.body.classList.add('no-webgl');report('3D paused because the graphics context was lost. Reload to try again.');};
  canvas.addEventListener('webglcontextlost',contextLost);
  document.addEventListener('visibilitychange',visibility);window.addEventListener('resize',resize);
  updateCamera(camera,state.progress,mobile);
  if(!document.hidden)frame=requestAnimationFrame(draw);
  return {destroy(){
    destroyed=true;cancelAnimationFrame(frame);pointer.destroy();
    window.removeEventListener('resize',resize);document.removeEventListener('visibilitychange',visibility);canvas.removeEventListener('webglcontextlost',contextLost);
    const geometries=new Set<BufferGeometry>(), materials=new Set<Material>(), textures=new Set<Texture>();
    scene.traverse(object=>{
      if(object instanceof Mesh || object instanceof Line || 'isPoints' in object){
        const renderable=object as Mesh;geometries.add(renderable.geometry);
        (Array.isArray(renderable.material)?renderable.material:[renderable.material]).forEach(m=>materials.add(m));
      }
    });
    materials.forEach(m=>{Object.values(m).forEach(v=>{if(v instanceof Texture)textures.add(v);});m.dispose();});
    textures.forEach(t=>t.dispose());geometries.forEach(g=>g.dispose());environment.dispose();renderer.dispose();
  }};
}

