# Approach and inspection / 2026-11-04

No new buttons or hints. Wheel and vertical touch still move the route only
while receiving input. The last quarter of each leg reduces input gain smoothly
from 1 to .3, in both directions, including Instagram. Integration in small
input increments stops large deltas from skipping braking. A nonzero floor
ensures visits stay reachable. Reduced motion bypasses gain adjustment.

Pointer drag or horizontal touch may inspect an unfinished manual approach.
A pivot on the current sight ray and matching distance/orbit quaternion keep
the camera exactly where it was at handoff. Finished Instagram retains its
existing logo interaction. Explicit timed chapter flights are unchanged.

On resumed input, the inspection rotation fades over progress up to the next
visit. The camera rejoins around a focal pivot along an arc, not a straight
interpolation through the rock. Changing direction captures the current view
again. Pausing input never advances this blend. Final visit poses remain exact.

validate-approach checks forward/backward braking, reachability with large input,
real Camera orbit handoff and resume at five unfinished approaches across three
aspects, no autoplay and reversal during rejoin. Existing route and Instagram
arrival validations also pass in the working copy.

Backup: .migration-backups/before-approach-inspection-20261104/.

Installed verification: approach, three-asteroids, energy-arrival, journey-flight and production compilation pass. Browser verified unfinished asteroid approach, drag, resume to stop; unfinished Instagram approach, drag and final front view. No console errors. The sight-ray pivot uses nearest-object depth to keep the subject framed.
