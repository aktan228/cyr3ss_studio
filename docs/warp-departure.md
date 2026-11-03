# HOME departure warp / 2026-11-04

After the existing shell breakup, the first flight now uses an intro-style star
tunnel. JourneyWarp owns 720 desktop / 360 narrow deterministic stars, one line
batch plus one point batch. Lines lengthen to 15 units during acceleration and
shorten/fade on braking. The effect occupies progress .24–.48; no FOV change.
Nebula and ordinary star brightness dim during the rush and restore exactly.

All positions depend on route progress, so releasing the wheel freezes travel
and reversing input retraces it. No new loops, timers, external assets or deps.
Inspection clears the overlay; reduced motion skips it. GPU resources are
allocated once and disposed by SceneNavigation.destroy.

Per-ID screen-door visibility hides the previous incoming group while shards
are being moved to their route anchors. The first rock reveals at .40–.47,
after it is already stationed at ASTEROID 01. Others reveal only on later
approaches. Actual shard-to-route assignment drives the mask; first arrival
therefore contains exactly one asteroid for every starting camera orbit.
Ice is hidden before .8. Original fracture assets and loading intro are intact.

Working validation: journey-warp, three-asteroids, approach, journey-flight and
energy-arrival pass. Tests cover rush/brake, hidden relocation, sequential visit
visibility, ID assignment, freeze/reduced motion/inspection, shader bindings,
desktop/mobile buffers and disposal. Build and browser results follow install.

Backup: .migration-backups/before-warp-departure-20261104/.

Installed verification: journey-warp, three-asteroids, approach, energy-arrival and production compilation pass. Browser checked acceleration streaks, single first arrival without distant ice, onward travel to ASTEROID 02 and reverse to HOME. No console errors.

2026-11-04 replacement: the user rejected the earlier spiral-like polar tunnel.
The new visual is a planar linear spatial slip, with independent seeded Cartesian
samples filling the frame (including the center), and parallel straight streaks
at a .16 slope. All particles translate along that direction at varied speeds;
none orbit a center. Counts are 220 desktop / 110 narrow, two draw calls.
The star heads now have soft circular shader falloff. Current FOV/aspect set
the plane extent on each update. Warp timing, single arrival and controls stay.
Updated tests assert straight headings, translational motion, central coverage,
constant depth endpoints, resize, freeze/reduced motion and disposal.
Backup: .migration-backups/before-linear-warp-20261104/.

Linear replacement verification: installed warp, three-asteroids, approach and production compilation pass. Browser verified straight diagonal streaks across the frame and fade to one asteroid; no console errors.
