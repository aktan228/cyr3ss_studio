// WebGL adaptation of the particle/pusher design demonstrated by
// Christian Ortiz: https://github.com/cortiz2894/hologram-particles
export const noise = /* glsl */`
float hash(vec3 p) { return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453); }
float noise3(vec3 p) {
  vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
    mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z)*2.-1.;
}
vec3 flow(vec3 p) { return vec3(noise3(p),noise3(p+17.3),noise3(p+39.1)); }
`;

export const physicsUniforms = /* glsl */`
uniform sampler2D uRest;
uniform float uDt, uTime, uActive, uReset;
uniform vec3 uPointer, uVelocity, uAxis;
`;

export const velocityShader = physicsUniforms + noise + /* glsl */`
void main() {
  vec2 uv=gl_FragCoord.xy/resolution.xy;
  vec3 rest=texture2D(uRest,uv).xyz, off=texture2D(textureOffset,uv).xyz;
  vec3 vel=texture2D(textureVelocity,uv).xyz;
  vec3 pos=rest+off, delta=pos-uPointer;
  vec3 perp=delta-uAxis*dot(delta,uAxis);
  float dist=length(perp), speed=length(uVelocity);
  float influence=pow(1.-smoothstep(.16,.72,dist),1.5)*uActive;
  vec3 direction=normalize(perp/(dist+.0001)+uVelocity/(speed+.0001)*1.25+flow(rest*7.)*.25+vec3(.0001));
  vec3 force=direction*(22.+min(speed,8.)*9.)+flow(pos*3.+uTime*.6)*min(12.,speed*3.+1.);
  vel+=(force*influence-off*18.-vel*5.5)*uDt;
  vel*=min(1.,12./max(length(vel),.001));
  gl_FragColor=vec4(vel*(1.-uReset),1.);
}`;

export const offsetShader = physicsUniforms + /* glsl */`
void main() {
  vec2 uv=gl_FragCoord.xy/resolution.xy;
  vec3 off=texture2D(textureOffset,uv).xyz+texture2D(textureVelocity,uv).xyz*uDt;
  off*=min(1.,1.15/max(length(off),.001));
  vec3 rest=texture2D(uRest,uv).xyz, pos=rest+off;
  float r=length(pos.xz); pos.xz*=min(1.,1.85/max(r,.001));
  gl_FragColor=vec4((pos-rest)*(1.-uReset),1.);
}`;

export const particleVertex = noise + /* glsl */`
attribute vec2 aUv;
attribute vec3 aRest, aNormal;
attribute float aSeed;
uniform sampler2D uOffset;
uniform float uTime, uReveal, uSize, uMotion;
varying vec3 vNormal, vMacro;
varying float vGlow, vSeed;
void main() {
  vec3 off=texture2D(uOffset,aUv).xyz;
  float assemble=smoothstep(aSeed*.25,.7+aSeed*.3,uReveal);
  vec3 start=vec3(sin(aSeed*91.)*1.8,cos(aSeed*63.)*1.9,cos(aSeed*121.)*1.5);
  float mask=pow(noise3(aRest*.8+uTime*.04)*.5+.5,1.5);
  vec3 wobble=flow(aRest*1.4+uTime*.15)*.045*mask*uMotion;
  vec3 center=mix(start,aRest,assemble)+off+wobble;
  vNormal=normalize(normalMatrix*normal);
  vMacro=normalize(normalMatrix*aNormal);
  vGlow=clamp(length(off)*2.2,0.,1.)+4.*assemble*(1.-assemble);
  vSeed=aSeed;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(center+position*uSize*(.7+aSeed*.5),1.);
}`;

export const particleFragment = /* glsl */`
varying vec3 vNormal, vMacro;
varying float vGlow, vSeed;
uniform float uReveal;
void main() {
  if(uReveal<.005) discard;
  vec3 key=normalize(vec3(-.4,.7,1.)), fill=normalize(vec3(.7,-.4,.4));
  float macro=clamp((dot(normalize(vMacro),key)+.75)/1.75,0.,1.);
  float micro=clamp((dot(normalize(vNormal),key)+.45)/1.45,0.,1.);
  float rim=pow(1.-abs(normalize(vNormal).z),2.);
  vec3 color=vec3(.32,.56,.84)*(.24+macro*micro*.95);
  color+=vec3(.06,.2,.55)*max(0.,dot(normalize(vNormal),fill))*.55;
  color+=vec3(.1,.3,.6)*rim*.2;
  color=mix(color,vec3(1.5,2.7,4.),clamp(vGlow,0.,1.));
  color*=.88+vSeed*.24;
  gl_FragColor=vec4(color,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export const shellVertex = /* glsl */`
varying vec3 vPosition, vNormal, vView;
void main(){vPosition=position;vec4 mv=modelViewMatrix*vec4(position,1.);vView=-mv.xyz;vNormal=normalize(normalMatrix*normal);gl_Position=projectionMatrix*mv;}`;
export const shellFragment = noise + /* glsl */`
uniform float uTime,uReveal;
varying vec3 vPosition,vNormal,vView;
void main(){
  float rim=pow(1.-abs(dot(normalize(vNormal),normalize(vView))),2.7);
  float line=1.-smoothstep(.01,.065,abs(noise3(vPosition*3.+vec3(uTime*.15,0.,0.))));
  float pulse=pow(sin(vPosition.y*3.-uTime)*.5+.5,3.);
  float fade=1.-smoothstep(1.55,1.95,abs(vPosition.y));
  float a=(rim*.09+rim*line*(.04+pulse*.12))*fade*uReveal;
  gl_FragColor=vec4(.16,.48,1.,a);
}`;
