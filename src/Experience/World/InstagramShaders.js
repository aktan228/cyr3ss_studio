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
// Three compact moving zones in icon coordinates, through front and back.
// Smooth union keeps their combined strength bounded when they overlap.
float vortexMask(vec3 rest, float time) {
  float angle=time*.48;
  float radius=.95+.5*sin(time*.19);
  vec2 center=vec2(cos(angle),sin(angle))*radius;
  float angle2=-time*.37+2.094;
  float radius2=.98+.42*sin(time*.23+1.7);
  vec2 center2=vec2(cos(angle2),sin(angle2))*radius2;
  float angle3=time*.42+4.189;
  float radius3=1.02+.4*sin(time*.17+3.1);
  vec2 center3=vec2(cos(angle3),sin(angle3))*radius3;
  float a=1.-smoothstep(.18,.72,length(rest.xy-center));
  float b=1.-smoothstep(.18,.72,length(rest.xy-center2));
  float c=1.-smoothstep(.18,.72,length(rest.xy-center3));
  return 1.-(1.-a)*(1.-b)*(1.-c);
}
vec3 livingOffset(vec3 rest, vec3 surfaceNormal, float seed, float time, float stir, float pulse) {
  vec3 n=normalize(surfaceNormal);
  vec3 tangent=normalize(cross(n,abs(n.z)<.9?vec3(0,0,1):vec3(0,1,0)));
  vec3 bitangent=cross(n,tangent);
  float id=seed*71.37;
  // Most of the time the original dense icon is intact. During a pulse,
  // neighbouring particles follow the same field rather than flying out
  // independently along their normals.
  float amount=.32+max(pulse*.68,stir*.65);
  vec3 p=rest*2.8+vec3(time*.65,-time*.48,time*.37);
  vec3 field=curlFlow(p+curlFlow(p*.65)*.5);
  vec3 surfaceFlow=field-n*dot(field,n);
  float band=exp(-pow((rest.y-sin(time*.68)*1.25)/.65,2.));
  vec3 stirring=surfaceFlow*(.16+.22*band);
  float twist=sin(rest.y*2.1+time*.85)*amount*.11;
  vec3 bend=vec3(-rest.y,rest.x,0.)*twist;
  vec3 wave=n*sin(rest.y*3.+rest.x*2.-time*1.7)*.025*band;
  vec3 grain=(tangent*sin(time*2.1+id)+bitangent*cos(time*2.5+id*1.7))*.004;
  return (grain+(stirring+wave)*amount+bend)*vortexMask(rest,time)*.25;
}
`;

export const physicsUniforms = /* glsl */`
uniform sampler2D uRest, uNormals;
uniform float uDt, uTime, uActive, uReset, uStir, uFlow;
uniform vec3 uPointer, uPointerFrom, uVelocity, uAxis;
`;

export const velocityShader = physicsUniforms + noise + /* glsl */`
void main() {
  vec2 uv=gl_FragCoord.xy/resolution.xy;
  vec4 anchor=texture2D(uRest,uv);
  vec3 rest=anchor.xyz, off=texture2D(textureOffset,uv).xyz;
  vec3 vel=texture2D(textureVelocity,uv).xyz;
  float seed=anchor.w;
  vec3 n=normalize(texture2D(uNormals,uv).xyz);
  vec3 pos=rest+livingOffset(rest,n,seed,uTime,uStir,uFlow)+off;
  vec3 delta=pos-uPointerFrom;
  vec3 segment=uPointer-uPointerFrom;
  delta-=uAxis*dot(delta,uAxis);
  segment-=uAxis*dot(segment,uAxis);
  float along=clamp(dot(delta,segment)/max(dot(segment,segment),.000001),0.,1.);
  vec3 perp=delta-segment*along;
  float perpLen=length(perp);
  vec3 radialDir=perpLen>.0001?perp/perpLen:normalize(n+vec3(.001,0.,0.));
  float speed=min(length(uVelocity),8.);
  float depthDist=abs(dot(pos-uPointer,uAxis));
  float depthFalloff=exp(-depthDist*depthDist*1.1);
  vec3 bigCurl=curlFlow(pos*1.35+vec3(uTime*.28,-uTime*.22,uTime*.19));
  float radius=.34+.05*noise3(rest*3.5+uTime*.4);
  float influence=exp(-dot(perp,perp)/(radius*radius))*uActive;
  float pushMask=influence*mix(.45,1.,depthFalloff);
  float hoverMask=exp(-dot(perp,perp)/(.20*.20))*uActive*depthFalloff;
  vec3 direction=uVelocity/max(length(uVelocity),.0001);
  vec3 sweepImpulse=(direction*(1.8+speed*4.5)+radialDir*(1.2+speed*2.8)+uAxis*(speed*.9)+bigCurl*(1.6+speed*3.2))*pushMask;
  vec3 hoverPush=(radialDir*2.4+uAxis*.5)*hoverMask;
  vel+=(sweepImpulse+hoverPush)*mix(.75,1.30,seed)*uDt*4.2;
  // Igloo-style Reynolds velocity steering + orthogonal curl ribbon return.
  float dist=length(off);
  vec3 homeDir=dist>.0001?-off/dist:vec3(0.);
  float returnSpeed=mix(2.2,3.8,seed)*smoothstep(0.,.28,dist);
  vec3 tangentCurl=bigCurl-homeDir*dot(bigCurl,homeDir);
  vec3 desiredVel=homeDir*returnSpeed+tangentCurl*(min(dist,.9)*3.2);
  float activeSteer=mix(2.8,4.6,seed)*(1.-min(1.,pushMask*1.15));
  vel=mix(vel,desiredVel,1.-exp(-activeSteer*uDt));
  vec3 cPos=texture2D(uRest,uv).xyz+off;
  float rWall=length(cPos.xz);
  float wallPush=smoothstep(1.68,2.01,rWall);
  if(wallPush>.001){
    vec2 wallN=cPos.xz/max(rWall,.0001);
    float outR=dot(vel.xz,wallN);
    if(outR>0.)vel.xz-=wallN*outR*(.65+.35*wallPush);
    vel.xz-=wallN*wallPush*4.2*uDt;
    vel.xz+=vec2(-wallN.y,wallN.x)*wallPush*1.1*uDt;
  }
  float yWall=smoothstep(1.65,1.98,abs(cPos.y));
  if(yWall>.001){
    float ySign=sign(cPos.y);
    float outY=vel.y*ySign;
    if(outY>0.)vel.y-=ySign*outY*(.65+.35*yWall);
    vel.y-=ySign*yWall*4.2*uDt;
  }
  vel*=min(1.,9.5/max(length(vel),.001));
  gl_FragColor=vec4(vel*(1.-uReset),1.);
}`;

export const offsetShader = physicsUniforms + /* glsl */`
void main() {
  vec2 uv=gl_FragCoord.xy/resolution.xy;
  vec3 off=texture2D(textureOffset,uv).xyz+texture2D(textureVelocity,uv).xyz*uDt;
  off*=min(1.,1.55/max(length(off),.001));
  vec3 rest=texture2D(uRest,uv).xyz, pos=rest+off;
  float r=length(pos.xz); pos.xz*=min(1.,2.01/max(r,.001));
  pos.y=clamp(pos.y,-1.98,1.98);
  gl_FragColor=vec4((pos-rest)*(1.-uReset),1.);
}`;

export const particleVertex = noise + /* glsl */`
attribute vec2 aUv;
attribute vec3 aRest, aNormal;
attribute float aSeed;
uniform sampler2D uOffset, uParticleVelocity;
uniform float uTime, uReveal, uMorph, uSize, uMotion, uStir, uFlow;
uniform float uPreviousTime, uPreviousFlow, uPreviousStir, uFrameDt;
varying vec3 vNormal, vMacro, vRest;
varying float vGlow, vSeed, vSpeed;
void main() {
  vec3 off=texture2D(uOffset,aUv).xyz;
  float assemble=smoothstep(aSeed*.18,.78+aSeed*.22,uMorph);
  float azimuth=aSeed*6.283185+uTime*.45*uMotion;
  float latitude=aUv.y*2.-1.;
  float ring=sqrt(max(0.,1.-latitude*latitude));
  vec3 radial=vec3(cos(azimuth)*ring,latitude,sin(azimuth)*ring);
  float charge=noise3(radial*5.+uTime*.8*uMotion);
  vec3 start=radial*(.88+charge*.13+sin(aSeed*71.+uTime*4.*uMotion)*.05);
  vec3 wobble=livingOffset(aRest,aNormal,aSeed,uTime,uStir,uFlow)*uMotion;
  vec3 previousWobble=livingOffset(aRest,aNormal,aSeed,uPreviousTime,uPreviousStir,uPreviousFlow)*uMotion;
  vec3 deformationVelocity=(wobble-previousWobble)/max(uFrameDt,.001);
  vec3 velocity=texture2D(uParticleVelocity,aUv).xyz+deformationVelocity;
  vSpeed=smoothstep(.025,.8,length(velocity))*uMotion;
  vec3 center=mix(start,aRest,assemble)+(off+wobble)*assemble;
  vNormal=normalize(normalMatrix*normal);
  vMacro=normalize(normalMatrix*mix(radial,aNormal,assemble));
  float changing=clamp(abs(uFlow-uPreviousFlow)/max(uFrameDt,.001),0.,1.);
  vGlow=(1.-assemble)*(.45+.3*sin(aSeed*93.+uTime*6.*uMotion))+min(length(off)*.28,.35)+1.6*assemble*(1.-assemble)+changing*(.18+vSpeed*.45)*vortexMask(aRest,uTime);
  vSeed=aSeed;
  vRest=aRest;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(center+position*uSize*(.7+aSeed*.5)*smoothstep(0.,.25,uReveal),1.);
}`;

export const particleFragment = /* glsl */`
varying vec3 vNormal, vMacro, vRest;
varying float vGlow, vSeed, vSpeed;
uniform float uReveal,uTime,uMotion;
void main() {
  if(uReveal<.005) discard;
  vec3 key=normalize(vec3(-.4,.7,1.)), fill=normalize(vec3(.7,-.4,.4));
  float macro=clamp((dot(normalize(vMacro),key)+.75)/1.75,0.,1.);
  float micro=clamp((dot(normalize(vNormal),key)+.45)/1.45,0.,1.);
  float rim=pow(1.-abs(normalize(vNormal).z),2.);
  vec3 color=vec3(.32,.56,.84)*(.24+macro*micro*.95);
  color+=vec3(.06,.2,.55)*max(0.,dot(normalize(vNormal),fill))*.55;
  color+=vec3(.1,.3,.6)*rim*.2;
  color=mix(color,vec3(.3,.85,1.3),vSpeed*.55);
  color+=vec3(.08,.25,.42)*vSpeed;
  color+=vec3(.45,1.1,1.65)*clamp(vGlow,0.,.85);
  float sheen=pow(sin(dot(vRest,vec3(.7,1.5,.9))*2.4-uTime*1.56*uMotion)*.5+.5,8.);
  color+=vec3(.12,.25,.38)*sheen;
  color*=.88+vSeed*.24;
  gl_FragColor=vec4(color,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export const shellVertex = /* glsl */`
attribute vec3 aBary;
uniform float uTime,uMotion,uShell;
varying vec3 vPosition,vBary;
void main(){
  vec3 p=position;
  float section=smoothstep(0.,1.,uShell);
  p.xz*=mix(.08,1.,section);
  p.y*=mix(.05,1.,section);
  float breath=sin(p.y*1.35+uTime*.45)+sin(p.x*1.1+p.z*.8-uTime*.33)*.45;
  p.xz*=1.+breath*.018*uMotion;
  // Continuous waves deform the mesh itself, with no angular seam.
  float twist=sin(uTime*.22+position.y*.9)*.045*uMotion;
  mat2 turn=mat2(cos(twist),-sin(twist),sin(twist),cos(twist));
  p.xz=turn*p.xz;
  p.xz+=vec2(sin(uTime*.27+position.y*1.4),cos(uTime*.23-position.y*.9))*.025*uMotion;
  p.y+=sin(position.x*1.8+position.z*1.3+uTime*.4)*.03*uMotion;
  vPosition=position;vBary=aBary;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
}`;
export const shellFragment = noise + /* glsl */`
uniform float uTime,uShell,uFlow,uMotion;
varying vec3 vPosition,vBary;
void main(){
  float t=uTime*uMotion;
  vec3 width=max(fwidth(vBary),vec3(.00001));
  vec3 edges=smoothstep(vec3(0.),width*.85,vBary);
  float wire=1.-min(min(edges.x,edges.y),edges.z);
  // Sparse triangle edges float inside a faint, softly varying haze.
  float field=noise3(vPosition*1.5+vec3(t*.13,-t*.21,t*.09));
  float islands=smoothstep(-.05,.6,field);
  float shimmer=pow(sin(dot(vPosition,vec3(.8,1.25,.6))*2.-t*.85)*.5+.5,5.);
  float fade=1.-smoothstep(1.55,2.05,abs(vPosition.y));
  float height=(vPosition.y+2.05)/4.1;
  float built=1.-smoothstep(uShell-.025,uShell+.025,height);
  float scan=exp(-pow((height-uShell)/.045,2.))*sin(uShell*3.14159265);
  float strength=.012+islands*(.07+shimmer*.13)+scan*.14;
  float haze=smoothstep(.05,.7,field)*.012;
  float alpha=(wire*strength*.45+haze)*fade*built*uShell;
  if(alpha<.0008)discard;
  vec3 color=mix(vec3(.26,.52,.85),vec3(.55,.9,1.2),shimmer);
  gl_FragColor=vec4(color,alpha);
}`;
