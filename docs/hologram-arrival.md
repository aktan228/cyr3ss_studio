# Hologram arrival camera / 2026-11-03

Only the final ASTEROID 04 → SOCIALS segment changes. Camera first turns toward
the destination, approaches above the container (76 degrees elevation, radius
1.3 × the responsive arrival distance), then descends on an arc to the front.
The overhead point is at progress .988. Smootherstep joins preserve position
and zero velocity at the phase boundaries, without a lookAt up-axis singularity.
Focus remains on the hologram throughout the descent. The former .07-radian
final elevation is removed, so arrival is level with the container center.

Final-segment damping is 2.5 instead of 18 for ordinary motion, giving roughly
2.8 seconds from ASTEROID 04 to SOCIALS on a direct chapter click. The late
high point gives the existing container assembly time to become visible.
Partial scroll positions still hold; reversing follows the same path upward
and back to the asteroid. Reduced motion retains the previous fast response
and snaps to chapter poses. Earlier route segments retain their behavior.

Both creation and resize use arrivalDirection; the arc is derived from actual
route endpoints. At the final stop the existing orbit camera receives exactly
the same position, target and quaternion. The hologram/field/rings/assets are
unchanged. Validation: tools/validate-hologram-arrival.mjs covers rotated route
frames, three aspect ratios, overhead/front angles, camera clearance, phase
joins, lookAt stability, reverse travel, resize, duration and orbit handoff.
Browser preview verified the overhead pose and the descent to the final front
view without WebGL console errors. Automated route/flow/installation regression
checks and the production build passed (existing large-chunk warning).
Actual phone performance has not been measured.

Rollback: .migration-backups/before-overhead-hologram-arrival-20261103/.
