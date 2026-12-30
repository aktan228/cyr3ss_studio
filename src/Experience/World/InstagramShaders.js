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
  float angle=time*.85;
  float radius=.88+.52*sin(time*.31);
  vec2 center=vec2(cos(angle),sin(angle))*radius;
  float angle2=-time*.72+2.094;
  float radius2=.92+.46*sin(time*.35+1.7);
  vec2 center2=vec2(cos(angle2),sin(angle2))*radius2;
  float angle3=time*.78+4.189;
  float radius3=.96+.44*sin(time*.29+3.1);
  vec2 center3=vec2(cos(angle3),sin(angle3))*radius3;
  float a=1.-smoothstep(.16,.68,length(rest.xy-center));
  float b=1.-smoothstep(.16,.68,length(rest.xy-center2));
  float c=1.-smoothstep(.16,.68,length(rest.xy-center3));
  return 1.-(1.-a)*(1.-b)*(1.-c);
}
vec3 livingOffset(vec3 rest, vec3 surfaceNormal, float seed, float time, float stir, float pulse) {
  vec3 n=normalize(surfaceNormal);
  vec3 tangent=normalize(cross(n,abs(n.z)<.9?vec3(0,0,1):vec3(0,1,0)));
  vec3 bitangent=cross(n,tangent);
  float id=seed*71.37;
  // Igloo-style continuously alive hologram: crisp recognizable core with
  // subtle all-over grain shimmer and 3 faster roaming curl-flow plumes peeling off
  // and curling right back onto the silhouette.
  float amount=.62+max(pulse*.42,stir*.55);
  vec3 p=rest*2.2+vec3(time*1.05,-time*.86,time*.68);
  vec3 field=curlFlow(p+curlFlow(p*.72)*.68);
  vec3 surfaceFlow=field-n*dot(field,n);
  float mask=vortexMask(rest,time);
  float edgeBias=smoothstep(.45,1.25,length(rest.xy));
  float plume=pow(mask,1.15)*mix(.65,1.35,seed);
  // Subtle continuous ambient crawl over the entire logo so it never looks static.
  vec3 grain=(tangent*sin(time*3.4+id)+bitangent*cos(time*4.0+id*1.7)+n*sin(time*2.6+id*.6)*.45)*.014;
  // Roaming chaotic wisps drifting outward along curl ribbons while preserving silhouette.
  vec3 outward=normalize(vec3(rest.xy,rest.z*.35)+n*.45+vec3(.0001));
  vec3 wispDrift=(field*.24+surfaceFlow*.14+outward*(.06+.14*edgeBias)*max(0.,sin(time*1.75+id*.37)))*plume*amount;
  float twist=sin(rest.y*2.0+time*1.35)*amount*.08*mask;
  vec3 bend=vec3(-rest.y,rest.x,0.)*twist;
  vec3 wave=n*sin(rest.y*3.2+rest.x*2.1-time*2.7)*.032*mask*amount;
  return grain+wispDrift+bend+wave;
}
`;

// Shared by both simulation passes and the instanced particle renderer.
const shapeMorph = /* glsl */`
uniform sampler2D uC3, uC3Normals;
uniform float uShape;
float shapePhase(float seed, vec3 origin) {
  float delay=.18*seed+.12*clamp(.5+.34*origin.x,0.,1.);
  return smoothstep(delay,delay+.7,uShape);
}
vec3 shapePoint(vec3 origin,vec3 target,float t,float seed) {
  float arc=4.*t*(1.-t);
  float angle=seed*6.2831853;
  vec3 bend=vec3(-origin.y,origin.x,0.)*.16+vec3(cos(angle)*.13,sin(angle)*.13,.36*sin(3.*angle));
  return mix(origin,target,t)+bend*arc;
}
vec3 shapeNormal(vec3 n,vec2 uv,float t) {
  vec3 blended=mix(n,texture2D(uC3Normals,uv).xyz,t);
  return dot(blended,blended)<.00001?n:normalize(blended);
}
`;

export const physicsUniforms = shapeMorph + /* glsl */`
uniform sampler2D uRest, uNormals;
uniform float uDt, uTime, uActive, uReset, uStir, uFlow;
uniform vec3 uPointer, uPointerFrom, uVelocity, uAxis;
`;

export const velocityShader = physicsUniforms + noise + /* glsl */`
void main() {
  vec2 uv=gl_FragCoord.xy/resolution.xy;
  vec4 anchor=texture2D(uRest,uv);
  float phase=shapePhase(anchor.w,anchor.xyz);
  vec3 rest=shapePoint(anchor.xyz,texture2D(uC3,uv).xyz,phase,anchor.w);
  vec3 off=texture2D(textureOffset,uv).xyz;
  vec3 vel=texture2D(textureVelocity,uv).xyz;
  float seed=anchor.w;
  vec3 n=shapeNormal(texture2D(uNormals,uv).xyz,uv,phase);
  vec3 pos=rest+livingOffset(rest,n,seed,uTime,uStir,uFlow)+off;
  vec3 delta=pos-uPointerFrom;
  vec3 segment=uPointer-uPointerFrom;
  delta-=uAxis*dot(delta,uAxis);
  segment-=uAxis*dot(segment,uAxis);
  float along=clamp(dot(delta,segment)/max(dot(segment,segment),.000001),0.,1.);
  vec3 perp=delta-segment*along;
  float perpLen=length(perp);
  vec3 radialDir=perpLen>.0001?perp/perpLen:normalize(n+vec3(.001,0.,0.));
  float speed=min(length(uVelocity),13.);
  float depthDist=abs(dot(pos-uPointer,uAxis));
  float depthFalloff=exp(-depthDist*depthDist*.88);
  vec3 bigCurl=curlFlow(pos*1.35+vec3(uTime*.28,-uTime*.22,uTime*.19));
  float radius=.44+min(speed*.022,.28)+.05*noise3(rest*3.4+uTime*.4);
  float influence=exp(-dot(perp,perp)/(radius*radius))*uActive;
  float wakeRadius=radius*1.32;
  float wake=exp(-dot(perp,perp)/(wakeRadius*wakeRadius))*smoothstep(3.0,10.,speed)*uActive;
  float pushMask=influence*mix(.50,1.,depthFalloff);
  float hoverMask=exp(-dot(perp,perp)/(.29*.29))*uActive*depthFalloff;
  vec3 direction=uVelocity/max(length(uVelocity),.0001);
  vec3 sweepImpulse=(direction*(2.0+speed*4.3)+radialDir*(1.3+speed*2.6)+uAxis*(speed*.8)+bigCurl*(1.7+speed*3.1))*pushMask;
  vec3 wakeImpulse=(direction*(speed*.65)+bigCurl*(.9+speed*.38))*wake;
  vec3 hoverPush=(radialDir*2.55+uAxis*.5)*hoverMask;
  vel+=(sweepImpulse+wakeImpulse+hoverPush)*mix(.75,1.32,seed)*uDt*4.35;
  // Igloo-style Reynolds velocity steering + orthogonal curl ribbon return.
  float dist=length(off);
  vec3 homeDir=dist>.0001?-off/dist:vec3(0.);
  float returnSpeed=mix(1.85,3.1,seed)*smoothstep(0.,.28,dist);
  vec3 tangentCurl=bigCurl-homeDir*dot(bigCurl,homeDir);
  vec3 desiredVel=homeDir*returnSpeed+tangentCurl*(min(dist,1.0)*3.25);
  float activeSteer=mix(2.25,3.85,seed)*(1.-min(1.,max(pushMask,wake*.5)*1.15));
  vel=mix(vel,desiredVel,1.-exp(-activeSteer*uDt));
  vec3 cPos=rest+off;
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
  vel*=min(1.,10.8/max(length(vel),.001));
  gl_FragColor=vec4(vel*(1.-uReset),1.);
}`;

export const offsetShader = physicsUniforms + /* glsl */`
void main() {
  vec2 uv=gl_FragCoord.xy/resolution.xy;
  vec3 off=texture2D(textureOffset,uv).xyz+texture2D(textureVelocity,uv).xyz*uDt;
  off*=min(1.,1.60/max(length(off),.001));
  vec4 anchor=texture2D(uRest,uv);
  vec3 rest=shapePoint(anchor.xyz,texture2D(uC3,uv).xyz,shapePhase(anchor.w,anchor.xyz),anchor.w);
  vec3 pos=rest+off;
  float r=length(pos.xz); pos.xz*=min(1.,2.01/max(r,.001));
  pos.y=clamp(pos.y,-1.98,1.98);
  gl_FragColor=vec4((pos-rest)*(1.-uReset),1.);
}`;

export const particleVertex = shapeMorph + noise + /* glsl */`
attribute vec2 aUv;
attribute vec3 aRest, aNormal;
attribute float aSeed;
uniform sampler2D uOffset, uParticleVelocity;
uniform float uTime, uReveal, uMorph, uSize, uMotion, uStir, uFlow;
uniform float uPreviousTime, uPreviousFlow, uPreviousStir, uFrameDt;
varying vec3 vNormal, vMacro, vRest;
varying float vGlow, vSeed, vSpeed, vShape, vGlyph;
void main() {
  vec3 off=texture2D(uOffset,aUv).xyz;
  vec4 target=texture2D(uC3,aUv);
  vShape=shapePhase(aSeed,aRest);
  vGlyph=target.w;
  vec3 rest=shapePoint(aRest,target.xyz,vShape,aSeed);
  vec3 surface=shapeNormal(aNormal,aUv,vShape);
  float h=clamp((rest.y+1.4)/2.8,0.,1.);
  float scan=smoothstep(h*.72+aSeed*.14,h*.72+aSeed*.14+.18,uReveal*1.06);
  vec3 wobble=livingOffset(rest,surface,aSeed,uTime,uStir,uFlow)*uMotion;
  vec3 previousWobble=livingOffset(rest,surface,aSeed,uPreviousTime,uPreviousStir,uPreviousFlow)*uMotion;
  vec3 deformationVelocity=(wobble-previousWobble)/max(uFrameDt,.001);
  vec3 velocity=texture2D(uParticleVelocity,aUv).xyz+deformationVelocity;
  vSpeed=smoothstep(.12,1.35,length(velocity))*uMotion;
  vec3 center=rest+vec3(0.,(1.-scan)*.08,0.)+(off+wobble)*scan;
  vNormal=normalize(normalMatrix*normal);
  vMacro=normalize(normalMatrix*surface);
  float changing=clamp(abs(uFlow-uPreviousFlow)/max(uFrameDt,.001),0.,1.);
  float scanEdge=scan*(1.-scan)*4.;
  vGlow=.38*vShape*(1.-vShape)+scanEdge*.28+min(length(off)*.11,.14)+min(length(wobble)*.22,.09)+changing*(.09+vSpeed*.18)*vortexMask(rest,uTime);
  vSeed=aSeed;
  vRest=rest;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(center+position*uSize*(.7+aSeed*.5)*scan,1.);
}`;

export const particleFragment = /* glsl */`
varying vec3 vNormal, vMacro, vRest;
varying float vGlow, vSeed, vSpeed, vShape, vGlyph;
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
  color=mix(color,vec3(.3,.85,1.3),vSpeed*.28);
  color+=vec3(.04,.12,.22)*vSpeed;
  color+=vec3(.32,.78,1.25)*clamp(vGlow,0.,.32);
  float sheen=pow(sin(dot(vRest,vec3(.7,1.5,.9))*2.4-uTime*1.56*uMotion)*.5+.5,8.);
  color+=vec3(.12,.25,.38)*sheen;
  vec3 brand=mix(vec3(.94,.97,1.),vec3(.005,.23,1.),vGlyph);
  color=mix(color,brand*(.47+.75*macro*micro)+color*.23,vShape);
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
