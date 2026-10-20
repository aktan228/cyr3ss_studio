// Polar plasma filaments, a tilted shock ring and a white stellar core.
// Included in the existing transition pass; no textures or particle objects.
export const supernovaGLSL = `
  float novaHash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }
  float novaNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(novaHash(i), novaHash(i + vec2(1.0, 0.0)), f.x),
      mix(novaHash(i + vec2(0.0, 1.0)), novaHash(i + vec2(1.0)), f.x), f.y);
  }
  float novaFbm(vec2 p) {
    float sum = 0.0, weight = 0.5;
    for (int i = 0; i < 4; i++) {
      sum += weight * novaNoise(p);
      p = mat2(1.6, -1.2, 1.2, 1.6) * p + 3.7;
      weight *= 0.5;
    }
    return sum;
  }
  vec3 stellarExplosion(vec2 p, float progress) {
    float t = clamp(progress / 0.24, 0.0, 1.0);
    float r = length(p);
    float angle = atan(p.y, p.x);
    float expansion = mix(0.095, 0.92, pow(t, 0.72));
    // Circular coordinates avoid a visible seam at the polar angle wrap.
    vec2 direction = p / max(r, 0.0001);
    float turbulence = novaFbm(direction * 5.2 + vec2(r * 7.0 - t * 3.0, t * 2.4));
    float shellDistance = r - expansion * (0.87 + turbulence * 0.24);
    float shell = exp(-pow(shellDistance / (0.018 + expansion * 0.13), 2.0));
    float detail = novaFbm(p * 32.0 - direction * t * 7.0);
    float filaments = pow(max(0.0, 1.0 - abs(detail - 0.48) * 12.0), 3.0);
    float clouds = shell * (0.16 + turbulence * 0.55 + filaments * 2.7);
    vec3 plasma = mix(vec3(0.04, 0.22, 0.8), vec3(0.8, 0.48, 0.23),
      smoothstep(0.52, 0.76, turbulence));
    vec3 energy = plasma * clouds * 1.65;
    float innerCloud = exp(-r * r / max(0.01, expansion * expansion * 0.7));
    energy += vec3(0.06, 0.23, 0.55) * innerCloud * (0.1 + filaments * 0.4);

    // An expanding, slightly corrugated shockwave viewed at an oblique angle.
    vec2 ringP = mat2(0.985, -0.174, 0.174, 0.985) * p;
    ringP.y /= 0.29;
    float ringRadius = length(ringP);
    float ringAngle = atan(ringP.y, ringP.x);
    float ringSize = expansion * 1.65;
    float ripple = sin(ringAngle * 17.0 + t * 8.0) * 0.004;
    float ringDistance = abs(ringRadius - ringSize + ripple);
    float ring = exp(-ringDistance / (0.008 + t * 0.009));
    float ringGlow = exp(-ringDistance / 0.05);
    energy += vec3(0.28, 0.6, 1.0) * (ring * 2.7 + ringGlow * 0.36);

    float coreSize = mix(0.058, 0.105, smoothstep(0.0, 0.18, t));
    float core = exp(-pow(r / coreSize, 1.7));
    float halo = exp(-r / (0.10 + t * 0.12));
    float rays = pow(abs(sin(angle * 13.0 + turbulence * 1.8)), 16.0);
    energy += vec3(0.76, 0.9, 1.0) * core * 8.0;
    energy += vec3(0.14, 0.43, 0.9) * halo * (0.7 + rays * 1.4);
    float flare = exp(-abs(p.y) * 210.0) * exp(-abs(p.x) * 2.7);
    energy += vec3(0.26, 0.48, 0.9) * flare * 1.5;
    // Faint opposed jets and sparse ejecta around the expanding shell.
    vec2 jetP = mat2(0.8, -0.6, 0.6, 0.8) * p;
    float jets = exp(-abs(jetP.x) / (0.008 + abs(jetP.y) * 0.023)) * exp(-abs(jetP.y) * 3.0);
    energy += vec3(0.13, 0.42, 0.8) * jets * smoothstep(0.035, 0.10, r) * 0.65;
    vec2 dustCell = floor(p * 210.0);
    float seed = novaHash(dustCell);
    float dust = smoothstep(0.985, 1.0, seed) * exp(-length(fract(p * 210.0) - 0.5) * 12.0);
    dust *= exp(-pow((r - expansion * 1.3) / (0.07 + t * 0.16), 2.0));
    energy += vec3(0.45, 0.7, 1.0) * dust * 3.0;
    return energy;
  }
`
