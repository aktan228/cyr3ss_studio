# Space arrival / 2026-11-01

The former EclipseIntro entry point now runs an 11-second first-person approach:
0–2 s drifting into an asteroid field, 2–7.5 s acceleration and banked head turns,
7.5–11 s braking and settling onto the existing HOME view.

FlightPath.js owns the time/distance curve (Hermite velocity-continuous joins),
lateral motion and yaw/pitch/roll. FOV opens from 45 to 66 degrees at speed,
then returns exactly to 45. The final position and orientation match the existing
home camera. Orbit updates are suspended during the intro; pre-ready touch input
is ignored. Normal route navigation resumes on completion.

FlightScenery.js owns one instanced asteroid field (90 desktop / 48 narrow),
three procedural planets, a ring, one batched star-trail field (900 / 480), and a
local flight light. Objects remain in world space as the camera moves. Trail
length grows with acceleration; the distant star shell follows the flight camera
and returns to its HOME origin during arrival. Temporary geometry/materials and
listeners are removed after arrival. No new external assets or dependencies.

SKIP INTRO and Escape finish immediately. Reduced motion goes directly to HOME;
a hidden tab pauses the clock. Resize recomputes home framing while preserving
the current flight time. The existing loading manager still starts the intro
only after real scene assets load.

Validation: node tools/validate-space-intro.mjs checks monotonic route travel,
acceleration/braking, velocity joins, three viewport proportions, pause/resize,
Escape/reduced motion, exact HOME handoff, and GPU resource disposal. Production
build passed with the existing large-chunk warning. Browser preview verified
the flight frames, mineral asteroid shader, SKIP INTRO to HOME, and onward
navigation to ASTEROID 01; no console errors. The optional backend is offline
in the preview (existing warning). Initial localhost access was resolved by
starting the preview server with network permission and opening a fresh tab.
Real phone FPS and visual parity with Igloo have not been established.

Rollback: .migration-backups/before-space-intro-20261101/ contains all replaced
files and AGENTS.md. New files are listed in the installation script.
