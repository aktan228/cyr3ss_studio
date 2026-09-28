import { AdditiveBlending, BufferGeometry, Float32BufferAttribute, Group, Mesh, Points, ShaderMaterial, Vector3 } from 'three';
import { projects } from '../config/projects';
export function createAssembly(logo: Group, mobile: boolean) {
  const targets: number[] = [], starts: number[] = [];
  const vertices: Vector3[] = [];
  logo.updateMatrixWorld(true);
  logo.traverse(object => {
    if (!(object instanceof Mesh)) return;
    const attribute = object.geometry.getAttribute('position');
    for(let i=0; i<attribute.count; i+=3) vertices.push(new Vector3().fromBufferAttribute(attribute,i).applyMatrix4(object.matrixWorld));
  });
  const count = mobile ? 1100 : 2200;
  for(let i=0;i<count;i++) {
    let point: Vector3;
    if(i<count*.55 && vertices.length) point=vertices[i%vertices.length];
    else {
      const project=projects[i%projects.length];
      const angle=i*2.39996, y=1-2*((i*.618033)%1), r=Math.sqrt(1-y*y);
      point=new Vector3(Math.cos(angle)*r,y,Math.sin(angle)*r).multiplyScalar(project.radius).add(new Vector3(...project.position));
    }
    targets.push(point.x,point.y,point.z);
    starts.push(point.x+Math.sin(i*4.7)*14, point.y+Math.cos(i*1.31)*10, point.z+Math.sin(i*2.3)*7);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(targets,3));
  geometry.setAttribute('aStart',new Float32BufferAttribute(starts,3));
  const material = new ShaderMaterial({
    transparent:true, depthWrite:false, blending:AdditiveBlending,
    uniforms:{uProgress:{value:0},uPixelRatio:{value:Math.min(devicePixelRatio,1.6)}},
    vertexShader:`attribute vec3 aStart; uniform float uProgress; uniform float uPixelRatio; varying float vAlpha;
      void main(){float t=smoothstep(0.0,.82,uProgress); vec3 p=mix(aStart,position,t);vec4 mv=modelViewMatrix*vec4(p,1.0);
      gl_Position=projectionMatrix*mv;gl_PointSize=clamp(25.0/-mv.z,1.0,3.0)*uPixelRatio;vAlpha=(1.0-smoothstep(.65,1.0,uProgress))*.85;}`,
    fragmentShader:`varying float vAlpha;void main(){float d=length(gl_PointCoord-.5); if(d>.5)discard;gl_FragColor=vec4(.4,.65,1.0,vAlpha*(1.0-d*2.0));}`,
  });
  return new Points(geometry,material);
}

