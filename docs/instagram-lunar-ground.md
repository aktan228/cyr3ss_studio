# Lunar close-up ground — 2026-10-31

The user rejected the enlarged HOME texture as visibly pixelated and clarified that the final view should resemble standing on the Moon. This supersedes reuse of the HOME maps in the close-up terrain; the HOME planet and its assets remain unchanged.

InstagramPlanetSurface now owns a dense, nonuniform terrain grid concentrating vertices near the logo/camera. Desktop: 224×224 cells, 100,352 triangles; narrow: 144×144 cells, 41,472 triangles. Extent is ±140 local units. A broad curvature approximation uses radius 600 rather than the earlier 75-unit globe, flattening the horizon. Deterministic geometric impact bowls/rims, low hills and small noise create relief; the landing datum remains Y=-1.43. 110/50 low-poly pebbles use one instanced draw call.

Matte neutral regolith uses a custom MeshStandardMaterial shader: broad tonal variation, fine grain and derivative micro-bump, with pixel-footprint attenuation in the distance to limit shimmer. No enlarged colour or normal images, no blue emissive cracks. Terrain and stones have roughness 1 and zero metalness. These are procedural lunar-style features, not actual lunar survey data or a physically accurate lunar surface.

The final camera, particle logo and floating field are unchanged. Reveal/reversal, hidden-tab behaviour and reduced-motion navigation use the existing flow. The new module owns its geometry/materials and disposes them, without touching HOME maps, geometry or materials.

Validation: validate-instagram-surface.mjs checks dense finite topology, budgets, absence of source colour/normal maps and emissive cracks, support datum, standing camera at three aspect ratios, visibility and source asset lifetime. Existing input/state test passes. Production bundling is checked separately. These tests do not compile GLSL or establish visual quality; browser verification and real-device FPS remain outstanding due to the previously recorded local browser access limitation.


User clarification: HOME appearance belongs on the ground. Dense crater geometry and micro-detail remain, with actual HOME map images cloned at independent RepeatWrapping and planar UV .18 cycles/unit. Source emission callback is preserved, intensity scaled to .6. Texture objects are owned/disposed locally; HOME images/materials remain unchanged. This supersedes the previous no-map/no-blue-crack description.


Atlas correction: inspection of the embedded HOME baseColor confirmed triangular image islands and large unused black regions. Full-image repetition was invalid. Ground sampling now folds tile coordinates into an interior region of a valid atlas facet (.09,.55),(.02,.675),(.16,.675), with extra barycentric margin, explicit texture gradients and a stone-colour fallback for near-black samples. The same remapping applies to emission. Source sphere tangent-space normal/roughness/metalness/AO maps are disabled on the plane; procedural micro-bump remains. This is a local facet reuse, not a seamless rebake of the whole planet. Tests inspect shader hook output but do not execute GLSL; visual verification remains outstanding.
