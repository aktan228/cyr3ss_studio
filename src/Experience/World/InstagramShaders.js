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
  float d=(rest.y-sin(time*.68)*1.25)/.65;
  float band=exp(-d*d);
  vec3 stirring=surfaceFlow*(.16+.22*band);
  float twist=sin(rest.y*2.1+time*.85)*amount*.11;
  vec3 bend=vec3(-rest.y,rest.x,0.)*twist;
  vec3 wave=n*sin(rest.y*3.+rest.x*2.-time*1.7)*.025*band;
  vec3 grain=(tangent*sin(time*2.1+id)+bitangent*cos(time*2.5+id*1.7))*.004;
  // A short torsional wake moves the front and back bevels in opposite
  // directions. Use the damped turn speed so the stroke settles on release.
  vec3 wake=vec3(rest.z, .09*sin(id), -rest.x*.23)*stir*(.075+.036*seed);
  return (grain+(stirring+wave)*amount+bend)*vortexMask(rest,time)*.25 + wake;
}
`;

export const physicsUniforms = /* glsl */`
uniform sampler2D uRest;
uniform float uDt, uActive, uReset;
uniform vec3 uPointer, uPointerFrom, uVelocity, uAxis;
`

export const velocityShader = physicsUniforms + /* glsl */`
uniform sampler2D uLinks;
void main() {
  vec2 uv = gl_FragCoord.xy / resolution.xy;
  vec4 anchor = texture2D(uRest, uv);
  vec3 off = texture2D(textureOffset, uv).xyz;
  vec3 vel = texture2D(textureVelocity, uv).xyz;
  float speed = length(uVelocity);
  if (uActive > .5 && speed > .001) {
    // The swept brush works in the actual rotated display plane. A parked
    // pointer has no force, even while the camera or the logo is moving.
    vec3 delta = anchor.xyz + off - uPointerFrom;
    float depth = dot(delta, uAxis);
    delta -= depth * uAxis;
    vec3 segment = uPointer - uPointerFrom;
    segment -= uAxis * dot(segment, uAxis);
    delta -= segment * clamp(dot(delta, segment) / max(dot(segment, segment), .000001), 0., 1.);
    float weight = exp(-dot(delta, delta) * mix(13., 8.5, smoothstep(0., 5., speed))
      - depth * depth * 1.65);
    vec3 radial = delta / max(length(delta), .055);
    vec3 curl = cross(uAxis, radial);
    vec3 force = uVelocity + speed * (.45 * radial + .48 * curl - (.14 + .17 * anchor.w) * uAxis);
    // A wider tangential wake displaces the neighbours less than the core.
    float skirt = weight * (1. - weight);
    vel += curl * (speed * skirt * 3.2 * uDt);
    vel += force * weight * mix(10., 19., anchor.w) * uDt / (1. + .048 * speed);
  }
  // Couple offsets, not absolute positions. The stationary logo is an
  // exact equilibrium, including the gap between the lens and its frame.
  vec4 peers = floor(texture2D(uLinks, uv) * 255. + .5);
  vec3 leftOff = texture2D(textureOffset, (peers.xy + .5) / resolution.xy).xyz;
  vec3 rightOff = texture2D(textureOffset, (peers.zw + .5) / resolution.xy).xyz;
  vel += (leftOff + rightOff - 2. * off) * (32. * uDt);
  // Slightly underdamped. The coordinator caps the integrator step at 1/60 s.
  float frequency = mix(10.5, 16., anchor.w) * (1. + .17 * smoothstep(.035, .24, length(off)));
  vel -= (off * frequency + 1.81 * vel) * frequency * uDt;
  vel *= min(1., 4. / max(length(vel), .001));
  gl_FragColor = vec4(vel * (1. - uReset), 1.);
}`

export const offsetShader = physicsUniforms + /* glsl */`
void main() {
  vec2 uv = gl_FragCoord.xy / resolution.xy;
  vec3 off = texture2D(textureOffset, uv).xyz + texture2D(textureVelocity, uv).xyz * uDt;
  off *= min(1., .32 / max(length(off), .001));
  gl_FragColor = vec4(off * (1. - uReset), 1.);
}`

// A sphere impostor costs one transformed vertex per grain. Lighting is split
// between the bevel normal of the sculpture and the curved surface of a grain.
export const particleVertex = noise + /* glsl */`
attribute vec3 aOrbit;
attribute float aSeed;
uniform sampler2D uOffset, uParticleVelocity;
uniform float uTime, uReveal, uGather, uMorph, uSize, uProjection, uMotion, uStir, uFlow, uFineMotion, uTurnLight;
varying vec4 vLight;
varying vec2 vDisc;

vec2 turn(vec2 p, float angle) {
  vec2 rotor = vec2(cos(angle), sin(angle));
  return vec2(dot(p, vec2(rotor.x, -rotor.y)), dot(p, rotor.yx));
}

void main() {
  float t = uTime * uMotion;
  float dist = length(position.xy);
  float layer = smoothstep(-.31, .31, position.z);
  // Resolve the lens first, the outer ribbon next and the corner last.
  float corner = smoothstep(.56, .73, min(position.x, position.y)) * (1. - smoothstep(.17, .23, length(position.xy - vec2(.79))));
  float delay = .052 * aSeed + .14 * smoothstep(.68, 1.16, dist) + .072 * layer + .026 * corner;
  float phase = smoothstep(delay, delay + .71, uMorph);
  float free = 1. - phase;
  float pulse = phase * free * 4.;
  float radius = aOrbit.x;
  float twist = (1. - uGather) * (1.65 + .48 * radius);
  float ripple = sin(4.8 * radius - t * .92 + aSeed * .85);
  float spin = aOrbit.y + twist + .45 + .13 * ripple;
  vec2 radial = turn(position.xy / dist, spin * free);
  float farView = 1. - smoothstep(.02, .41, uGather);
  float height = aOrbit.z * (.97 - .23 * farView) + ripple * .11;
  // Spread the cloud before the arcs catch up. A small object seen through
  // the travel lens needs a legible silhouette even at sub-pixel grain size.
  float spread = 1. + .38 * farView;
  vec3 p = vec3(radial * mix(radius * spread, dist, phase), mix(height, position.z, phase));
  // The outer filaments linger behind the central fold. Both endpoints
  // stay fixed so a reversal cannot leave a seam in the finished icon.
  float filamentPhase = 5. * radius + 2. * aOrbit.y + aSeed * .53;
  p.z += pulse * (.17 * sin(filamentPhase) + .19 * (aSeed - .5) + .54 * (layer - .5));
  p.xy += pulse * radial * (.10 * (layer - .5) + .043 * sin(2. * filamentPhase));
  p.xy = turn(p.xy, pulse * (.17 + .11 * aSeed) * (1. - uGather * .4));

  // The camera first looks down -Y with screen-up -Z, then arcs to +Z.
  // Fold the disk upright as the lens locks, just behind the camera's turn.
  float fold = smoothstep(.36, 1., uMorph);
  p.yz = turn(p.yz, -1.5707963 * (1. - fold) + .59 * farView + pulse * (aSeed - .5) * .19);
  vec3 off = texture2D(uOffset, uv).xyz;
  float wake = smoothstep(.04, 2.2, length(texture2D(uParticleVelocity, uv).xyz));
  p += phase * off;
  if (uMotion > .5 && uFineMotion > .5 && phase > .001) {
    p += phase * livingOffset(position, normal, aSeed, t, uStir, uFlow);
  }
  vec4 view = modelViewMatrix * vec4(p, 1.);
  gl_Position = projectionMatrix * view;

  float delayLight = (1. - aSeed) * .56;
  float scan = smoothstep(delayLight, delayLight + .44, uReveal);
  float scale = uProjection * projectionMatrix[1][1] / max(.1, -view.z);
  float diameter = uSize * scale * (.74 + aSeed * .46 + .08 * wake) * mix(.52, 1., phase);
  float radiusPx = max(.63, .5 * diameter);
  gl_PointSize = 2. * radiusPx + 1.;
  vDisc = vec2(radiusPx, gl_PointSize);

  vec3 N = normalize(normalMatrix * normal);
  vec3 key = normalize(vec3(-.46, .73, .64));
  float diffuse = max(0., dot(N, key));
  float side = max(0., dot(N, normalize(vec3(.65, -.3, .2))));
  float fresnel = 1. - abs(dot(N, normalize(-view.xyz)));
  float band = .5 + .5 * cos(position.x * 1.37 - position.y * .91 + 1.1 + t * .37);
  float glint = pow(max(0., dot(N, normalize(key + vec3(0., 0., 1.)))), 13.);
  float bright = smoothstep(.88, 1., aSeed);
  vec3 silver = vec3(.009, .021, .065) + mix(vec3(.12, .30, .57), vec3(.45, .69, .94), band) * diffuse;
  silver += vec3(.025, .098, .26) * side + vec3(.047, .11, .23) * fresnel * fresnel;
  silver += vec3(.38, .55, .73) * glint;
  silver *= (.54 + .4 * band) * (.52 + .82 * aSeed);
  silver *= mix(vec3(.62,.76,.94), vec3(1.07,1.04,1.), layer);
  float bevel = (1. - abs(normal.z)) * (.36 + .64 * side);
  float turnRim = smoothstep(.27, .92, fresnel) * (.53 + .47 * N.x * uTurnLight);
  silver += vec3(.055,.13,.23) * turnRim * uStir * phase;
  float shoulder = bevel * (1. - smoothstep(.48, .95, bevel));
  silver += vec3(.043,.076,.098) * shoulder * phase;
  silver += vec3(.039,.114,.204) * bevel * (.51 + .49 * layer + .28 * uStir);
  silver += vec3(.035,.073,.11) * pulse * (1. - layer);
  silver += vec3(.19, .44, .68) * (wake * .76 + .27 * bright + uStir * .21);
  silver *= .76 + .24 * smoothstep(-.22,.18,position.z);
  silver += vec3(.035,.12,.23) * fresnel * (1. - diffuse) * phase;

  float core = 1. - smoothstep(.21, .88, radius);
  float filament = .5 + .5 * cos(10. * radius - twist - t * .57);
  vec3 cloud = mix(vec3(.028, .11, .31), vec3(.46, .78, 1.13), core * .78 + filament * .22);
  cloud *= (.32 + aSeed * .77) * (.96 + .64 * height);
  cloud += vec3(.51, .75, 1.) * bright;
  float alpha = scan * mix(.67, 1., phase) * smoothstep(.08, 1.12, max(diameter, .68));
  vec3 energy = mix(cloud, silver, phase) + pulse * vec3(.055, .13, .2);
  float peak = max(energy.r, max(energy.g, energy.b));
  vLight = vec4(energy / (1. + .25 * max(0., peak - .65)), alpha);
}`

export const particleFragment = /* glsl */`
varying vec4 vLight;
varying vec2 vDisc;
void main() {
  vec2 delta = (gl_PointCoord - .5) * vDisc.y;
  float r = length(delta);
  float alpha = vLight.a * (1. - smoothstep(vDisc.x - .5, vDisc.x + .5, r));
  if (alpha < .035) discard;
  vec2 xy = delta / vDisc.x;
  float z = sqrt(max(0., 1. - dot(xy, xy)));
  float micro = max(0., dot(vec3(xy.x, -xy.y, z), vec3(-.35, .56, .75)));
  gl_FragColor = vec4(vLight.rgb * (.52 + .57 * micro), alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

export const shellVertex = /* glsl */`
attribute vec3 aBary;
uniform float uTime, uMotion, uShell;
varying vec3 vPosition, vBary;
void main() {
  vec3 p = position;
  float t = uTime * uMotion;
  float twist = (.2 * p.y + .055 * sin(t * .21 + p.y)) * (1. - smoothstep(1.1, 1.75, abs(p.y)));
  p.xz = mat2(cos(twist), sin(twist), -sin(twist), cos(twist)) * p.xz;
  p.xz *= mix(.64, 1., uShell);
  vPosition = position;
  vBary = aBary;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
}`

export const shellFragment = /* glsl */`
uniform float uTime, uMotion, uShell;
varying vec3 vPosition, vBary;
void main() {
  float t = uTime * uMotion;
  vec3 edges = smoothstep(vec3(0.), max(fwidth(vBary) * .69, vec3(.00001)), vBary);
  float wire = 1. - min(min(edges.x, edges.y), edges.z);
  float height = (vPosition.y + 1.915) / 3.83;
  float built = 1. - smoothstep(uShell - .04, uShell + .04, height);
  float sweep = (height - uShell) * 13.;
  float scan = exp(-sweep * sweep) * sin(uShell * 3.14159265);
  float field = sin(dot(vPosition, vec3(1.7, 2., 2.5)) - t * .33);
  field += .54 * sin(dot(vPosition, vec3(2.3, -1.4, 1.6)) + t * .62);
  float islands = smoothstep(.37, 1.48, field);
  float cap = 1. - smoothstep(1.5, 1.915, abs(vPosition.y));
  float scatter = exp(-sweep*sweep*.23) * sin(uShell * 3.14159265);
  float alpha = (wire * (.003 + .051 * islands + .075 * scan) + .016 * scatter * (.4 + .6 * islands))
    * cap * built * uShell;
  if (alpha < .001) discard;
  gl_FragColor = vec4(.18, .46, .86, alpha);
}`
