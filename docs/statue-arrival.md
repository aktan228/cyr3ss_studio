> Perpendicular-view update (2026-11-03): align above the center by progress .948,
> then descend on the exact vertical axis with sight perpendicular to the scene
> until .99. The ball stays hidden before alignment and appears in .948–.952;
> its .55 s morph starts at .952. Only the last .99–1 interval arcs to front.
> Top-view camera-up is horizontal (-front), avoiding the 90-degree lookAt
> singularity. The final ellipse rotates up continuously back to world-up.
> Updated main-project build and route/flow/installation checks pass. Browser
> preview confirms the centered top view and final front view without errors.

# Sky / crown / face arrival — 2026-11-03

The installation no longer turns itself toward the visitor. Container and logo
are upright in their fixed destination frame throughout construction and the
approach. Only explicit logo drag can roll the icon; particle flow and shell
breathing remain.

SOCIALS is placed below the preceding corridor by 1.5 × initial arrivalDistance
+ 2 units. The camera therefore comes from the sky instead of visibly climbing
above the object first. The final leg looks toward the upper part of the statue,
flies to a crown waypoint at progress .99, then descends along an arc to stand
at the center-height front view. The crown position accounts for the container
height and responsive framing distance; available altitude limits it on resize.
Smootherstep phase joins and nonvertical sightlines avoid jumps and up-axis flips.
The final camera pose is identical to the orbit handoff. Earlier stops are intact;
reverse scroll follows the same route back up and away.

Energy transformation starts at progress .952 while still approaching. The
sphere-to-logo morph lasts .55 s instead of waiting for the camera to stop and
then running for 2 s. The container has a separate 1.1 s build clock, so it can
finish drawing/scanning as the camera descends. Normal chapter timing resolves
the ball before the crown pass. Reduced motion snaps to the formed state; hidden
tabs pause both clocks. Their delta is capped separately from GPU physics.

Validation: validate-energy-arrival covers fixed installation orientation,
short energy duration before the crown, independent container construction,
descent without preliminary climb, crown proximity, final framing, three
aspects / rotated route frames, clearance, phase joins, reverse, resize,
reduced motion, hidden tabs and disposal. Existing flow/installation checks pass.
Main-project production build, route and flow/installation regressions passed
(existing large-chunk warning). Browser QA confirmed the formed icon at the
crown waypoint and descent to the front with no console errors. Real-phone
FPS was not measured.

Rollback: .migration-backups/before-sky-statue-arrival-20261103/.
