# Continuous vortex motion and speed colour — 2026-10-31

The existing velocity compute shader now applies a continuous time-dependent curl force projected onto the local surface tangent, plus local rotational acceleration. It runs without pointer movement. The damped restoring force still keeps particles near their original anchors; this is a bounded vortex particle simulation, not an incompressible fluid solver or the original Igloo VDB system. Periodic deformation and cursor input add to this movement. Fallback devices retain a modest continuous analytic field without compute.

The render shader samples the particle velocity render target. It adds the finite-difference velocity of the procedural deformation, using previous frame time, stirring and flow parameters. The resulting local particle speed controls a cool blue-to-cyan colour ramp. Rigid rotation of the entire icon is deliberately excluded so it does not make every particle glow equally.

Assembly and the changing phase of the existing deformation pulse add emission. This lights the deformation and restoration of Instagram, not a newly introduced transition to another logo. The model remains a single Instagram figure. Emission is limited to avoid a bright solid rim around the pointer. Reduced motion suppresses speed colour, flow and ongoing compute after reset.

Validation: existing input/state tests pass, extended with previous-frame uniform tracking, frame delta, velocity sampler fallback and compute output binding. Production bundling is checked separately. Tests stub compute and do not execute GLSL or measure final bloom appearance. Visual GPU validation remains outstanding due to the previously encountered local browser access limitation.


Stronger vortex update: base curl acceleration 2.2 → 5.2, local circulation 3 → 6, damping 4.8 → 4.2, faster field evolution and stronger continuous procedural motion. Spring stiffness 12 and displacement limits retained. Rotation and geometry unchanged. Visual verification remains outstanding.


Local moving patch update: automatic compute forces, procedural displacement and deformation emission share vortexMask in logo-local XY. The centre orbits at .48 rad/s with radius .95 + .5*sin(time*.19), passing through different features. Smooth support runs from .18 to .72; outside .72 forcing and procedural movement are exactly zero. Restoring spring/damping rise to 18/6.5 outside the patch so the wake settles. Cursor interaction remains independent. Visual GPU validation remains outstanding.


Three-zone update: two additional independently moving patches, with different phases, angular speeds and radial oscillations; the second travels in the opposite direction. Smooth union 1-(1-a)*(1-b)*(1-c) bounds influence to [0,1] without multiplying force in overlapping zones. The same union is used for compute, deformation and emission.
