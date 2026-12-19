import * as THREE from 'three'

export const rockNoiseGLSL = `
      float rockHash(vec3 p) {
        p = fract(p * 0.1031);
        p += dot(p, p.yzx + 33.33);
        return fract((p.x + p.y) * p.z);
      }
      float rockNoise(vec3 p) {
        vec3 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(rockHash(i), rockHash(i+vec3(1,0,0)), f.x),
                       mix(rockHash(i+vec3(0,1,0)), rockHash(i+vec3(1,1,0)), f.x), f.y),
                   mix(mix(rockHash(i+vec3(0,0,1)), rockHash(i+vec3(1,0,1)), f.x),
                       mix(rockHash(i+vec3(0,1,1)), rockHash(i+vec3(1,1,1)), f.x), f.y), f.z);
      }
`

// A small mipmapped density field is sampled in material space. Crevices
// stay attached during the tumble and minify along with the fragment.
export function mineralField() {
  const n = 32, pixels = new Uint8Array(n * n * n)
  let seed = 0x0177641b
  for (let i = 0; i < pixels.length; i++) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    pixels[i] = seed >>> 24
  }
  const field = new THREE.Data3DTexture(pixels, n, n, n)
  field.name = 'Basalt inclusions'
  field.format = THREE.RedFormat
  field.wrapR = field.wrapS = field.wrapT = THREE.RepeatWrapping
  field.minFilter = THREE.LinearMipmapLinearFilter
  field.magFilter = THREE.LinearFilter
  field.generateMipmaps = true
  field.needsUpdate = true
  return field
}

const sampledNoise = `
  uniform highp sampler3D uMinerals;
  float rockNoise(vec3 p) {
    return texture(uMinerals, (p + 0.5) / 32.0).r;
  }
`

// The pointer is in physical framebuffer pixels, including adaptive DPR.
const inspectGLSL = `
  uniform vec4 uInspectLight;
  float inspectFalloff() {
    vec2 q = (gl_FragCoord.xy - uInspectLight.xy) / max(1., uInspectLight.z);
    return uInspectLight.w * pow(max(0., 1. - dot(q,q)), 3.);
  }
`

// Preserve the source normal, albedo and crack maps. Remove the violet cast
// from the baked emission and give the shadow hemisphere a soft falloff.
export function applyCrustSurface(material, field, detail = { value: 1 }, inspect = { value: new THREE.Vector4() }) {
  material.defines = { ...material.defines, CRUST_BASALT: 1 }
  material.normalScale.setScalar(0.78)
  material.roughness = 0.88
  material.onBeforeCompile = shader => {
    shader.uniforms.uMinerals = { value: field }
    shader.uniforms.uInspectLight = inspect
    shader.uniforms.uStoneDetail = detail
    // The same skin covers the unbroken planet and its three travelling solids.
    // Fade in their individual finishes only after the joints part.
    if (material.defines.SHARD_INLAYS) {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vFinish;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\nvFinish = vec2(fractureParams.z, uArrange);')
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vFinish;')
    }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vStonePoint;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvStonePoint = position;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vStonePoint;\nuniform float uStoneDetail;\n' + sampledNoise + inspectGLSL)
      .replace('#include <color_fragment>', `
        #include <color_fragment>
        float crustGrain = uStoneDetail > .5 ? rockNoise(vStonePoint * 265.0) : .5;
        vec3 finish = vec3(0.);
        #ifdef SHARD_INLAYS
          finish = max(vec3(0.), 1. - abs(vec3(0.,1.,2.) - vFinish.x)) * vFinish.y;
        #endif
        // Low-frequency folds establish the scale of the crust. Sample
        // the same rest-space field on both sides of a fracture.
        float dust = rockNoise(vStonePoint * 24.0);
        float massif = rockNoise(vStonePoint * vec3(4.2, 6.3, 3.8));
        float bedding = dot(vStonePoint, vec3(.51, -.72, .27)) + .19 * massif + .016 * dust;
        float terrace = rockNoise(vec3(32. * bedding, 3.1 * vStonePoint.xz));
        float ledge = smoothstep(.45, .71, terrace) * smoothstep(.28, .72, massif);
        float albedo = dot(diffuseColor.rgb, vec3(.23, .69, .08));
        vec3 basalt = mix(vec3(.62, .70, .83), vec3(.99, .98, .96), smoothstep(.14, .54, albedo));
        float cavity = (1. - smoothstep(.02, .28, albedo)) * (1. - dust);
        float stratum = rockNoise(vStonePoint * vec3(11., 72., 17.) + dust * .72);
        float detailWeight = 1. - smoothstep(.002, .012, length(fwidth(vStonePoint)));
        crustGrain = mix(.5, crustGrain, detailWeight);
        float cleft = (1. - smoothstep(.12, .38, stratum)) * (1. - dust);
        float erosion = smoothstep(.32, .78, dust) * (1. - smoothstep(.32, .58, stratum));
        float ravine = (1. - smoothstep(.17, .46, terrace)) * (1. - massif);
        cavity = min(1., cavity + .33 * erosion + .37 * ravine);
        diffuseColor.rgb = basalt * albedo * (.53 + .37 * crustGrain + .20 * dust)
          * (1. - .32 * cavity) * (1. - cleft * (.19 + .49 * finish.x));
        diffuseColor.rgb *= .88 + .18 * massif + .14 * ledge - .23 * ravine;
        diffuseColor.rgb *= vec3(1.) + finish.y * vec3(-.18, .015, .21)
          - finish.z * vec3(.26, .25, .22) - .09 * finish.x;
      `)
      .replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        float crystals = smoothstep(.52, .84, crustGrain) * smoothstep(.18, .56, albedo);
        float facets = smoothstep(.51, .79, stratum) * smoothstep(.4, .79, dust);
        roughnessFactor = clamp(roughnessFactor + .1 * cavity - .26 * crystals
          + .07 * finish.x - .34 * facets * finish.y - .16 * finish.z, .34, .98);
      `)
      .replace('#include <normal_fragment_maps>', `
        #include <normal_fragment_maps>
        // Surface gradients follow the rest-space bedding around every edge.
        vec3 stoneX = dFdx(-vViewPosition), stoneY = dFdy(-vViewPosition);
        vec3 across = cross(stoneY, normal), alongBed = cross(normal, stoneX);
        float detStone = dot(stoneX, across);
        float heightStone = (.006 * massif + .0027 * ledge - .0024 * ravine
          + .0018 * stratum - .003 * cleft + .00052 * crustGrain - .0014 * erosion)
          * (1. + .32 * finish.x - .25 * finish.z);
        vec3 relief = dFdx(heightStone) * across + dFdy(heightStone) * alongBed;
        normal = normalize(normal - relief * sign(detStone) / max(abs(detStone), 1.e-8));
      `)
      .replace('#include <emissivemap_fragment>', `
        #ifdef USE_EMISSIVEMAP
          vec3 crack = texture2D(emissiveMap, vEmissiveMapUv).rgb;
          totalEmissiveRadiance *= max(crack.r, max(crack.g, crack.b)) * 0.145;
        #endif
      `)
      .replace('#include <lights_fragment_end>', `
        #include <lights_fragment_end>
        vec3 eye = normalize(vViewPosition);
        float incidence = dot(eye, nonPerturbedNormal);
        float horizon = pow(1.0 - clamp(incidence, 0., 1.), 3.0);
        float facing = smoothstep(-0.60, 0.89, dot(nonPerturbedNormal, vec3(.60, .71, .23)));
        float flecks = max(0., dot(normal, vec3(.52, .78, .35)));
        reflectedLight.indirectDiffuse *= mix(vec3(.16, .19, .27), vec3(1.1), facing);
        float rake = max(0., dot(normal, vec3(-.87, .38, .29)));
        // Directional masking below the shelves. Preserve cool fill in shade.
        float shelfShade = ravine * (.48 + .32 * (1. - flecks)) + .19 * cavity * (1. - rake);
        reflectedLight.directDiffuse *= (.88 + finish.x * (.32 * rake - .09)) * (1. - .56 * shelfShade);
        reflectedLight.indirectDiffuse *= 1. - .32 * shelfShade;
        reflectedLight.directSpecular *= 1. - .66 * shelfShade;
        reflectedLight.indirectSpecular += vec3(.028,.054,.086) * ledge * facing * flecks * horizon;
        reflectedLight.indirectSpecular += vec3(.13,.26,.39) *
          (finish.y * facets * rake * rake + finish.z * horizon * (.28 + .5 * facing));
        reflectedLight.indirectDiffuse += diffuseColor.rgb * (.045 + .045 * rake) * (1. - facing);
        float brushing = inspectFalloff();
        float edgeLight = horizon * facing * (1. - .6 * cavity);
        reflectedLight.indirectDiffuse += vec3(.016,.035,.059) * edgeLight;
        reflectedLight.indirectDiffuse += diffuseColor.rgb * brushing * finish.x * (.12 + .42 * rake);
        reflectedLight.indirectSpecular += vec3(.09,.16,.24) * brushing *
          (finish.y * facets * flecks + finish.z * horizon * (.5 + rake));
        reflectedLight.indirectDiffuse += vec3(.044,.091,.153) * brushing * (.26 + .74 * flecks) * (1. - cavity);
        reflectedLight.directSpecular *= .69 + .26 * dust + .31 * crystals + brushing * .36;
        reflectedLight.indirectSpecular += vec3(.105,.17,.23) * finish.y * facets * pow(rake, 5.);
        reflectedLight.indirectDiffuse += diffuseColor.rgb * (.12 * rake * finish.x + .085 * finish.z * horizon);
        reflectedLight.indirectDiffuse += diffuseColor.rgb * (.03 + .24 * flecks) * facing;
        reflectedLight.indirectSpecular += vec3(.16, .34, .60) * horizon *
          (.11 + .50 * facing) * (.36 + flecks + .35 * crustGrain);
      `)
  }
  material.customProgramCacheKey = () => 'persistent-planet-basalt-v4'
}

// Off-axis cleavage planes, fractured quartz and fine grain follow the
// original cut surfaces. No animated UVs or world-space projections.
export function applyRockSurface(material, { glow = false, glowStrength = 1, heat, veins, field,
  detail = { value: 1 }, inspect = { value: new THREE.Vector4() } } = {}) {
  const strength = Number.isFinite(glowStrength) ? Math.min(1, Math.max(0, glowStrength)) : 1
  material.defines = { ...material.defines, ROCK_SURFACE: 1 }
  material.onBeforeCompile = shader => {
    shader.uniforms.uStoneDetail = detail
    shader.uniforms.uInspectLight = inspect
    if (heat) shader.uniforms.uRockHeat = heat
    if (veins) shader.uniforms.uShardVeins = veins
    if (veins) {
      // Only the cut faces of the three rigid bodies carry fractureParams.
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying float vCutId;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\nvCutId = fractureParams.z;')
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vCutId;')
    }
    if (field) shader.uniforms.uMinerals = { value: field }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRockPosition;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvRockPosition = position;')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `
      #include <common>
      varying vec3 vRockPosition;
      ${inspectGLSL}
      uniform float uStoneDetail;
      ${heat ? 'uniform float uRockHeat;' : ''}
      ${veins ? 'uniform float uShardVeins;' : ''}
      ${field ? sampledNoise : rockNoiseGLSL}
      float inclusion(float along, float thickness) {
        float aa = max(fwidth(along) * .6, .0008);
        return (1. - smoothstep(thickness - aa, thickness + aa, abs(along))) * min(1., thickness / aa);
      }
    `)
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      float strata = rockNoise(vRockPosition * vec3(7., 4., 6.));
      float quartz = rockNoise(vRockPosition * 19.);
      float grain = rockNoise(vRockPosition * 52.);
      float grit = rockNoise(vRockPosition * 110.0);
      float powder = uStoneDetail > .5 ? rockNoise(vRockPosition * 310.) : .5;
      float band = dot(vRockPosition, vec3(-.38, .78, .46)) + (strata - .5) * .071 + (grain - .5) * .017;
      float beds = rockNoise(vec3(band * 84., vRockPosition.xz * 5.));
      float drift = (quartz - .5) * .023 + (grit - .5) * .007;
      float axial = band + drift;
      float shear = dot(vRockPosition, vec3(.63, .15, -.79)) + (quartz - .5) * .068 + (grain - .5) * .026;
      float shelf = inclusion(axial + .043, .0037) + inclusion(axial + .261, .0018)
        + inclusion(axial - .185, .0028) + inclusion(axial - .203, .0016);
      float cut = inclusion(shear + .107, .0023) + inclusion(shear - .213, .0033);
      float seams = (shelf + cut) * smoothstep(.23, .63, grain) * (.52 + .61 * quartz);
      float fleck = smoothstep(.62, .87, grit) * smoothstep(.42, .67, quartz);
      float pocketShade = (1. - smoothstep(.18,.55,beds)) * (1. - .6 * quartz);
      float hostDensity = clamp(.65 * beds + .54 * grit + .57 * quartz + .66 * powder - .82, .08, 1.65);
      vec3 host = mix(vec3(.079, .093, .128), vec3(.35, .36, .365), strata);
      diffuseColor.rgb = host * hostDensity * (1. - .33 * pocketShade) + vec3(.13, .19, .27) * (seams + fleck);
      ${veins ? `
        float basaltCut = 1. - step(.5, vCutId);
        float ironCut = step(1.5, vCutId);
        float iceCut = 1. - basaltCut - ironCut;
        float iron = ironCut * smoothstep(.42,.71,beds) * smoothstep(.33,.62,grit);
        diffuseColor.rgb *= mix(vec3(1.), vec3(.66,.84,1.07), iceCut);
        diffuseColor.rgb *= 1. - .31 * ironCut;
        diffuseColor.rgb += iron * vec3(.12,.14,.17);
        diffuseColor.rgb *= 1. - basaltCut * .43 * (1. - grit);
        diffuseColor.rgb += iceCut * vec3(.08,.15,.23) * fleck * (1. + quartz);
        diffuseColor.rgb *= 1. - .26 * ironCut * (1. - beds);
      ` : ''}
    `)
    if (veins) shader.fragmentShader = shader.fragmentShader
      .replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor + .09 * basaltCut - .21 * iceCut - .46 * iron, .34, .98);
      `)
      .replace('#include <metalnessmap_fragment>', `
        #include <metalnessmap_fragment>
        metalnessFactor = mix(metalnessFactor, .72, iron);
      `)
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `
      #include <normal_fragment_maps>
      float rockHeight = (-.0034 * pocketShade + beds * .0058 + grain * .006 + grit * .0023 + powder * .0014 - seams * .0016);
      ${veins ? 'rockHeight *= 1. + .32 * basaltCut - .24 * iron;' : ''}
      vec3 rockDx = dFdx(-vViewPosition), rockDy = dFdy(-vViewPosition);
      vec3 rockR1 = cross(rockDy, normal), rockR2 = cross(normal, rockDx);
      float rockDet = dot(rockDx, rockR1);
      normal = normalize(max(abs(rockDet), 0.000000001) * normal -
        sign(rockDet) * (dFdx(rockHeight) * rockR1 + dFdy(rockHeight) * rockR2));
    `)
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      outgoingLight += vec3(.043,.092,.155) * inspectFalloff() * (.21 + .79 * hostDensity);
      float rockLightness = dot(outgoingLight, vec3(.2126, .7152, .0722));
      float facing = max(0., dot(normal, vec3(.55, .75, .35)));
      float rim = pow(1. - clamp(dot(nonPerturbedNormal, normalize(vViewPosition)), 0., 1.), 3.);
      outgoingLight = mix(vec3(rockLightness) * vec3(.81, .91, 1.05), outgoingLight, .65);
      outgoingLight = outgoingLight / (1. + .94 * rockLightness);
      outgoingLight += diffuseColor.rgb * (.035 + facing * .30) + vec3(.035, .102, .21) * rim * hostDensity;
      ${glow ? `
        float hotVeins = seams * (.40 + 1.05 * fleck + .6 * powder);
        float blueHeat = hotVeins + fleck * .14;
        ${heat ? `
          // Recesses keep a cold reflection while exposed ridges lose heat.
          float scatter = (.25 + .75 * pocketShade) * (1. - .54 * facing);
          outgoingLight += vec3(.052,.21,.44) * uRockHeat * scatter * (.38 + quartz);
        ` : ''}
        ${veins ? 'blueHeat *= .7 + iceCut * .62 + ironCut * .16;' : ''}
        ${heat ? 'outgoingLight += vec3(.10,.43,.85) * uRockHeat * (hostDensity * .47 + blueHeat);' : ''}
        outgoingLight += vec3(.04, .43, 1.12) * blueHeat * ${veins ? 'uShardVeins' : strength.toFixed(3)};
      ` : ''}
      #include <opaque_fragment>
    `)
  }
  material.customProgramCacheKey = () => `cut-basalt-${glow}-${strength}-${!!heat}-${!!veins}-${!!field}`
}
