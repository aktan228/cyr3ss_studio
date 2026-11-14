# Downloaded intro models — 2026-11-15

The introductory flight now scatters the downloaded Game Piggs asteroids
`1a`, `1e`, and `2a`, and uses spacehead's `planet_with_asteroid_belt` in place
of the old smooth ringed sphere. The two other background planets and the
11-second camera path remain in place. The main HOME fracture/journey assets
are independent of this replacement.

## Preparation

The installed Steam Blender 5.3.0 was found through its Windows uninstall
registration. All work ran in a separate background process with
`--factory-startup --disable-autoexec`; downloaded source files were never saved.

Rebuild from the project directory:

```powershell
& 'C:\Program Files (x86)\Steam\steamapps\common\Blender\blender.exe' --background --factory-startup --disable-autoexec --python tools/blender/export_intro_assets.py
python tools/pack-intro-textures.py
```

The first script normalizes actual vertices around a centered unit radius,
triangulates and decimates the asteroid copies to 2,200 triangles each, and
reconstructs one PBR material per mesh. Texture coordinates survive decimation.
It exports the original planet sphere (3,968 triangles), reconstructs spherical
UVs, and converts the packed Stygia height image to a tangent normal map.
The old material had a dependency cycle; it is replaced in the export copy.

The original 200 particle instance matrices are evaluated at frame 1 and stored
in `public/models/intro/manifest.json`. A 220-triangle copy of the author's
displaced rock becomes the instanced belt prototype. The original sky card,
emitter surface, cameras, and lights are excluded from the exports.

The packing script bounds asteroid maps to 1K, the planet color to 2K, and the
belt-rock map to 512, and embeds JPEG images at quality 90. Re-encoding is
required because the Blender exporter can otherwise reuse original PNG bytes
despite an in-memory image resize. The resulting five GLBs total 4,613,740 bytes
(4.61 MB), plus an approximately 81 KB manifest.

## Runtime

`FlightScenery` loads the five models and manifest through the existing arrival
LoadingManager. An installation item keeps the opaque loader present until
decoded assets have been installed. A loading error uses the existing retry
screen and disposes scenery, including models that finish loading afterwards.

The flight uses three instanced asteroid fields (60 rocks on desktop / 32 on
narrow screens) and one instanced original belt (200 / 100). Three variants
therefore cost three field draws. The planet surface and atmospheric shell add
two draws, and the belt adds one. No new animation loop or dependency was added.

`IntroSurface` retains the source color, normal and roughness maps, adds subtle
mineral variation and a cold edge highlight, and provides a transparent blue
atmospheric limb. All objects use existing scene lights. On narrow screens the
belt system moves toward the center so it stays visible. Resize updates its
horizontal placement. Its normalized radius is scaled by 3.1; the original
belt's wide proportions are retained.

On HOME handoff the root is detached and the existing idle cleanup disposes
geometry, materials, textures, atmosphere shader, and instance buffers. Escape,
the metal SKIP button, reduced motion and hidden-tab pause retain their existing
behavior.

## Attribution

The downloaded planet license names **spacehead**, **CC BY 3.0**, and legacy
asset ID 62760; the supplied modern download URL uses ID 29297. The original
license is retained alongside the web models. The existing credits styles are
used for a visible `3D CREDITS` disclosure with author, model and license links,
and a description of modifications. Game Piggs is also credited.

## Verification

- `node tools/validate-intro-assets.mjs`: actual GLB structure, PBR maps,
  normalized pivots, triangle/payload budgets, three field variants, original
  particle transforms, desktop/mobile instance caps, flight clearance and
  disposal. Minimum conservative sphere clearance: 8.12 desktop / 8.99 narrow.
- `validate-space-intro`, `validate-three-asteroids`, `validate-journey-flight`:
  existing flight, HOME handoff, pause/resize/Escape/reduced motion and onward
  navigation checks pass.
- Browser QA: actual scene paused at 1/4/5.5/6.5 seconds using the separate
  `tools/intro-assets-qa.html` page; downloaded silhouettes, planet/belt,
  textures, atmosphere, narrow 390×844 composition and HOME handoff inspected.
  Preview images are in `design/previews/downloaded-intro-{desktop,mobile}.png`.
- Production build passes with existing Lucide `use client` and large chunk
  warnings. Physical-phone FPS has not been measured.

Backup of the former flight scenery:
`.migration-backups/before-downloaded-intro-20261115/`.
No deployment or push is part of this change.
