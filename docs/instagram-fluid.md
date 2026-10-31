# Intermittent fluid motion — 2026-10-31

Supersedes the independent normal-direction flights documented in instagram-flow.md. The user rejected their constantly loose silhouette.

Reference read: https://www.awwwards.com/igloo-inc-case-study.html, Interactive Particles. Abeto describe compressed VDB volume export, a swirling particle simulation forming models, and colour driven by particle speed. The article does not publish solver code, field equations or timings. This implementation is a procedural surface-field approximation, not a reconstruction of their volumetric solver.

Restored the original .11 rad/s rotation and fixed .06 X tilt, removing added rocking. Sampling, density, particle sizes and Instagram geometry are unchanged. Removed independent outward flight cycles completely.

The icon rests in its original dense form with only .004-unit micro motion. Every 16 seconds, an episode fades in at seconds 5–7, stays active to 9, and fades out by 11. A shared curl field projected onto the surface, a travelling band and a small twist produce coherent local mixing and deformation. The complete displacement fades to zero at the end, restoring the original contour. Automatic rotation supplies no stirring. User drag can raise stirring; the existing moving-cursor pusher and spring return remain.

Compute and vertex shaders use the same field and pulse uniform. Reduced motion disables the pulse. No new renderer, dependencies or assets.

Validation: validate-instagram-flow.mjs covers quiet intervals, peak strength, continuous fades, restored rotation, pointer input, reduced motion, fallback, hidden tab and disposal. Production bundling is checked separately. These checks do not execute GLSL or establish visual fidelity to Igloo; browser verification remains outstanding because of the previously encountered browser access limitation.


Update 2026-10-31: frame depth is now .48 (.55 including bevel), lens Z scale 2.2 and flash Z scale 1.8, applied before surface sampling. XY silhouette is unchanged. Auto rotation is .24 rad/s (approximately 26 seconds per turn); its stirring baseline uses the same exported constant. This supersedes the rotation value above.
