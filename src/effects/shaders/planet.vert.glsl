uniform float uTime;
uniform vec4 uHits[8];
uniform float uReveal;
varying vec3 vPosition;
varying vec3 vNormal;
varying vec3 vWorld;
varying float vWave;
float terrain(vec3 p) {
  return sin(p.x*13.0 + sin(p.z*9.0))*sin(p.y*17.0-p.z*5.0)*.014
    + sin(p.x*37.0+p.y*23.0)*sin(p.z*31.0)*.004;
}
void main() {
  vec3 n = normalize(position);
  float wave = 0.0;
  for(int i=0;i<8;i++) {
    float age = uTime-uHits[i].w;
    float distance = acos(clamp(dot(n,uHits[i].xyz),-1.0,1.0));
    float front = distance-age*1.35;
    float envelope = exp(-front*front*95.0)*exp(-age*1.05);
    if(age>=0.0 && age<4.5) wave += sin(front*36.0)*envelope;
  }
  vec3 displaced = position + n*(terrain(n)+wave*.055);
  vWave=wave;
  vPosition=n;
  vec4 world = modelMatrix*vec4(displaced,1.0);
  vWorld=world.xyz;
  vNormal=normalize(mat3(modelMatrix)*normal);
  gl_Position = projectionMatrix*viewMatrix*world;
}

