> Camera/sequence update: the installation is now fixed and the camera descends from the sky. Energy morph is .55 s during approach; see [statue-arrival.md](statue-arrival.md). The notes below describe the earlier version.

# Energy arrival / 2026-11-03

This supersedes the overhead-camera approach. ASTEROID 04 → SOCIALS now uses
the ordinary corridor path with no camera climb/dive. The camera still has the
existing slower final response (2.5), but the top/front reveal belongs to the
installation: it starts tilted 90 degrees toward the viewer, with the logo
flat in its local frame, then settles upright as the container constructs.
Counter-tilting the logo keeps its face readable. The settled icon sways
slightly in its own plane; drag can roll it without turning it edge-on.

During the approach, a charged particle sphere, soft cyan corona and procedural
electrical filaments occupy the destination. These are the same instanced
particles as the final logo; uMorph interpolates their sphere positions toward
the sampled Instagram surface. Their old fluid deformation and GPU interaction
resume when formed. A small EnergyOrb envelope fades as the particles settle.
It uses one sphere and one sprite, no external image or additional render loop.

Formation begins only when progress >= .9999 and navigation.transitioning is
false. Assembly then runs for 2 seconds: arcs draw and expand from the center,
separate to the ends, the triangular wall unfolds/scans into place, the energy
sphere reshapes into the logo and the corona fades. Stopping mid-flight leaves
the ball intact. Reverse travel unbuilds back into energy. No terrain/buttons.

The shared clock pauses in hidden tabs. Reduced motion shows the completed
installation immediately after arrival, without the animated morph; the
incoming energy remains still. All new geometry, materials and glow texture
are disposed by the existing hologram destroy lifecycle.

Validation: validate-energy-arrival covers straight-camera clearance at three
aspects, incoming flat placement and readable face, arrival gating, partial
container/morph states, reverse, hidden tab, reduced motion and resource disposal.
The earlier validate-hologram-arrival entry point now delegates to this scenario.
validate-instagram-flow's initial expectation now checks the incoming energy
particles instead of the superseded invisible-icon stage. Production build, energy-arrival, route and flow/installation regression
checks passed in the main project (existing large-chunk warning). Browser QA
confirmed the charged sphere and completed installation in a fresh tab with
no console errors after the particle-shader fix.

Rollback: .migration-backups/before-energy-hologram-arrival-20261103/.
