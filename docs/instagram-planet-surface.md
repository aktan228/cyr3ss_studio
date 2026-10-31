# Instagram on the HOME planet surface — 2026-10-31

The final scene now has terrain beneath the hologram, using the actual Imported_Planet geometry and cloned materials from the loaded planet-runtime.glb. Shared maps include the original colour, normals and blue crack emission. It is a local enlarged representation of the HOME planet at the final journey target; HOME itself, its spin, logo and fractures are not modified.

InstagramPlanetSurface scales the source body to a 75-unit local radius, fixes its orientation and raycasts the upper surface. The terrain is placed at local Y=-1.43, just beneath the existing Instagram frame. This produces nearby ground and a distant curved horizon while keeping the current logo size. Existing source normals/UVs remain unchanged. A per-material distant haze and subtle contact darkening/blue fill near the sign help integrate it into the scene. These are artistic shading effects, not raytraced shadows or an atmosphere solver.

Only the final arrival direction is raised by .07 radians at the same arrival distance; the camera looks gently down toward the logo. The same helper is used on resize. All other route stops and HOME camera orientation are unchanged. Existing scroll navigation reverses the route; terrain fades in over .9–.97 progress and disappears on departure. Particle rotation, local vortices, floating triangle field and haze remain.

The terrain owns cloned materials, but shares geometry and textures with HOME; destroy never disposes shared assets. The surface mesh is created only when the final hologram initializes. No new GLB download, Blender edits or exported assets.

Validation: validate-instagram-surface.mjs reads actual HOME GLB positions/indices in Node and checks reuse, raycast support height, standing camera clearance at three aspect ratios, fixed surface orientation, visibility and shared-resource lifetime. Existing validate-instagram-flow and validate-three-asteroids checks pass, including reversal, resizing/framing and reduced motion. Production bundling is checked separately. Node tests do not compile the terrain shader or validate the actual horizon/composition visually; visual GPU verification and real-device FPS remain outstanding because of previously recorded browser access limitations.

Backup before installation: .migration-backups/before-instagram-planet-surface-20261031/.
