uniform vec3 uColor;
uniform float uReveal;
uniform float uHover;
varying vec3 vPosition;
varying vec3 vNormal;
varying vec3 vWorld;
varying float vWave;
void main() {
  vec3 N=normalize(mix(normalize(vNormal),normalize(cross(dFdx(vWorld),dFdy(vWorld))),.22));
  vec3 V=normalize(cameraPosition-vWorld);
  vec3 L=normalize(vec3(-3.0,5.0,6.0));
  float diffuse=max(dot(N,L),0.0);
  float grain=sin(vPosition.x*190.0+sin(vPosition.y*131.0))*sin(vPosition.z*167.0);
  float veins=pow(abs(sin(vPosition.x*12.0+sin(vPosition.y*8.0)+vPosition.z*7.0)),18.0);
  float fresnel=pow(1.0-max(dot(N,V),0.0),3.6);
  float spec=pow(max(dot(N,normalize(L+V)),0.0),45.0);
  vec3 base=mix(vec3(.012,.017,.026),uColor*.10,.4+diffuse*.6);
  vec3 color=base*(.23+diffuse*1.8)*(1.0+grain*.13);
  color+=uColor*(fresnel*(.6+uHover*.4)+veins*.02)+vec3(.62,.74,.92)*spec*.22;
  color+=uColor*abs(vWave)*2.8;
  gl_FragColor=vec4(color,uReveal);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}

