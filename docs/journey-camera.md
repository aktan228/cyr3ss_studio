# Journey camera / 2026-11-04

The main scroll route now uses the intro's camera language: broad head turns,
banking and lateral drift with a constant 45-degree lens (updated by user request). JourneyFlight owns
the reversible overlay; JourneyPath owns world-space anchors and smootherstep
acceleration/braking. The initial shell-separation phase stays still.

Travel progress is paced in seconds: 5 s to the first asteroid, 3.5 s for each
following asteroid, 3 s for Instagram, plus brief target damping. Wheel/touch
still set the destination directly and retain arbitrary intermediate stops.
Reverse traversal follows the same poses. Skipping chapters traverses the route.

At every visit stop, offsets and turns vanish and FOV is exactly 45 degrees.
The final Instagram leg fades the overlay before alignment at .948, preserves
the exact perpendicular dive, and gives the crown-to-front arc about one second.
Resize framing uses the base FOV. Reduced motion bypasses travel pacing and
camera effects; hidden tabs pause navigation. No additional scene resources.

Validation: validate-journey-flight covers combined route/overlay clearance,
finite poses, continuity at stops, FOV endpoints, exact vertical arrival,
three aspects and rotated coordinates, pacing both ways and reduced motion.
Existing validate-three-asteroids and validate-energy-arrival also pass in the
working copy. Build and browser results are recorded after installation.

Rollback: restore JourneyPath.js, SceneNavigation.js and AGENTS.md from
.migration-backups/before-journey-camera-20261104/. Remove the new JourneyFlight.js,
tools/validate-journey-flight.mjs and this document if reverting the feature.

Installed-project verification: all five checks passed (journey-flight,
three-asteroids, energy-arrival, instagram-flow, instagram-installation).
Production source compiled successfully into a separate build-review directory;
public assets were not recopied. Existing Lucide use-client and large chunk
warnings remain. Browser verified HOME and all four asteroids, Instagram top
and front views, and reverse flight back to ASTEROID 04 at narrow/wide viewport.
No console errors. Real-device phone FPS was not measured.

2026-11-04 refinement: the user disliked the apparent pullback from expanding
the lens. JourneyFlight now keeps FOV at the configured 45 degrees throughout.
Physical travel, soft banking and head turns remain. Instagram travel was
halved from 6 to 3 seconds (plus brief settling), preserving the vertical dive.
Updated validation asserts constant FOV at every sample and under 3.5 seconds
for the final leg in both directions. All three route/arrival checks pass.
Backup: .migration-backups/before-steady-camera-20261104/.

Installed refinement: all three checks and production compilation pass. Browser verified traversal to ASTEROID 04 and the faster Instagram arrival; no console errors.

2026-11-04 manual-scroll refinement: wheel/touch/arrow-key advance now applies
progress directly on the next frame, with no timed backlog after release.
Crossing a visit stop holds the remainder of that gesture, enabling orbit.
Wheel resumes after an idle gap over 250 ms; touch resumes on a new swipe;
keyboard resumes on a new key press. Explicit chapter/header/hint clicks still
perform a requested timed flight. Wheel can interrupt that flight from its
current position. Constant lens and the faster explicit Instagram flight remain.
New checks cover no motion for 600 frames after release, wheel tails in both
directions, orbit handoff, fresh gestures/swipes and interruption of click travel.
Fracture geometry was inspected only: its three exterior surface patches are
10294, 10203 and 10223 triangles, explaining their nearly equal coverage.
Suggested future geometry change: asymmetric complementary cuts (roughly
50/30/20) rather than scaling existing pieces and breaking HOME reconstruction.
Backup: .migration-backups/before-manual-scroll-20261104/.

Manual-scroll verification: installed three-asteroids, journey-flight, energy-arrival and production compilation passed. Browser verified release pauses travel, wheel burst stops at ASTEROID 01, drag orbit works, fresh gesture resumes and reverse stops at the same asteroid; no console errors.
