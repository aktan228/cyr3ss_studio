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
// Curl of three scalar potentials: circulating flow instead of radial inflation.
vec3 curlFlow(vec3 p) {
  vec3 s=sin(p), c=cos(p);
  return vec3(-s.x*s.y-c.z*c.x,-s.y*s.z-c.x*c.y,-s.z*s.x-c.y*c.z)*.5;
}
vec3 livingOffset(vec3 rest, vec3 surfaceNormal, float seed, float time, float stir) {
  vec3 n=normalize(surfaceNormal);
  vec3 tangent=normalize(cross(n,abs(n.z)<.9?vec3(0,0,1):vec3(0,1,0)));
  vec3 bitangent=cross(n,tangent);
  float id=seed*71.37;
  // Independent 3–6 second excursions. The envelope and its derivative are
  // zero at the cycle boundary, so recycling never teleports a particle.
  float phase=fract(time*(.16+.18*fract(seed*17.31))+seed*13.17);
  float flight=smoothstep(.62,.77,phase)*(1.-smoothstep(.77,1.,phase));
  float angle=id+time*(1.6+fract(seed*31.7));
  vec3 outward=n*(.24+.28*fract(seed*23.71));
  vec3 orbit=(tangent*cos(angle)+bitangent*sin(angle))*(.10+.08*stir);
  vec3 p=rest*3.4+vec3(time*.85,-time*.65,time*.5);
  vec3 agitation=curlFlow(p)*(.045+stir*.065);
  agitation+=(tangent*sin(time*2.7+id)+bitangent*cos(time*3.1+id*1.7))*.014;
  return agitation+(outward+orbit)*flight*(1.+stir*.3);
}
`;

export const physicsUniforms = /* glsl */`
uniform sampler2D uRest, uNormals;
uniform float uDt, uTime, uActive, uReset, uStir;
uniform vec3 uPointer, uPointerFrom, uVelocity, uAxis;
`;

export const velocityShader = physicsUniforms + noise + /* glsl */`
void main() {
  vec2 uv=gl_FragCoord.xy/resolution.xy;
  vec4 anchor=texture2D(uRest,uv);
  vec3 rest=anchor.xyz, off=texture2D(textureOffset,uv).xyz;
  vec3 vel=texture2D(textureVelocity,uv).xyz;
  vec3 pos=rest+livingOffset(rest,texture2D(uNormals,uv).xyz,anchor.w,uTime,uStir)+off;
  vec3 delta=pos-uPointerFrom;
  vec3 segment=uPointer-uPointerFrom;
  delta-=uAxis*dot(delta,uAxis);
  segment-=uAxis*dot(segment,uAxis);
  float along=clamp(dot(delta,segment)/max(dot(segment,segment),.000001),0.,1.);
  vec3 perp=delta-segment*along;
  float speed=min(length(uVelocity),8.);
  // A soft, irregular swept brush. A stationary pointer applies no force.
  float radius=.38+.065*noise3(rest*5.+uTime*.4);
  float influence=exp(-dot(perp,perp)/(radius*radius))*uActive;
  vec3 direction=uVelocity/max(length(uVelocity),.0001);
  vec3 eddy=curlFlow(pos*4.+uTime*.8);
  vec3 across=cross(uAxis,direction);
  vec3 force=(direction*12.+across*noise3(rest*8.+uTime)*9.+eddy*19.)*speed;
  vel+=(force*influence-off*12.-vel*4.8)*uDt;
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
uniform float uTime, uReveal, uSize, uMotion, uStir;
varying vec3 vNormal, vMacro;
varying float vGlow, vSeed;
void main() {
  vec3 off=texture2D(uOffset,aUv).xyz;
  float assemble=smoothstep(aSeed*.25,.7+aSeed*.3,uReveal);
  vec3 start=vec3(sin(aSeed*91.)*1.8,cos(aSeed*63.)*1.9,cos(aSeed*121.)*1.5);
  vec3 wobble=livingOffset(aRest,aNormal,aSeed,uTime,uStir)*uMotion;
  vec3 center=mix(start,aRest,assemble)+off+wobble;
  vNormal=normalize(normalMatrix*normal);
  vMacro=normalize(normalMatrix*aNormal);
  vGlow=min(length(off)*.26,.22)+.65*assemble*(1.-assemble);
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
  color=mix(color,vec3(.65,1.05,1.5),clamp(vGlow,0.,.45));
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
