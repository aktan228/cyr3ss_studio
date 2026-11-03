# Asymmetric fracture / 2026-11-04

Weighted multi-source crack-guided growth replaces three almost equal patches.
Surface triangle coverage: 49.707%, 29.997%, 20.296%. All 30720 original exterior
triangles belong to exactly one part. A common wall field makes neighboring
cuts match; the wall relief amplitude is .052. Each part is a closed manifold
with positive signed volume, validated before export. Original runtime GLB and
source Blender scenes are unchanged; generation runs in a separate Blender.

Final morphs: massive rock, flattened elongated slab, small irregular splinter.
Different radii and anisotropic proportions retain the existing GPU morph
contract. Desktop final volumes .34415/.20683/.11130; mobile .34329/.20639/.11099.
Assets remain two primitives and three IDs; sizes 7,031,428 / 5,184,444 bytes.

Per-part shader phase delays and per-chip release delays replace simultaneous
release. All phase endpoints are still exactly zero/one, with no accumulating
simulation, so reverse scroll follows the same geometry. No navigation changes.

Working-copy validation: three-asteroids (using new asset directory) and
cracking-shell pass. They cover asymmetry, source coverage, normals/bounds,
positive volumes, target clearance, three IDs, shader hooks, reverse assembly,
reduced motion and manual-scroll stops. Separate Blender geometry preview
was rendered and inspected; it does not substitute for browser verification.

Rollback files: .migration-backups/before-asymmetric-fracture-20261104/.

Installed verification: all four checks and production compilation pass. Browser inspected all three new rocks and reverse wheel assembly back to intact HOME; no shader/console errors. Actual phone FPS was not measured.

Flight tumble refinement: fracturePhases.spin now runs from 0 to 2π across
visible flight (.78–1) with smootherstep easing. Per-ID staggered shader turns
are +1, -1, +2 about the existing distinct axes. Full revolutions preserve
the viewing orientation; reverse scroll retraces the same rotation. Vertex,
normal and tangent transforms share the same rotation. Manual release freezes
flight tumble; existing slow idle rotation at the viewing stops is preserved.
No assets, scene geometry, dependencies or render loops added.

Flight tumble verification: installed three-asteroids/journey-flight and production compilation passed. Browser inspected rotating flight poses and reverse assembly back to HOME; no console errors.
