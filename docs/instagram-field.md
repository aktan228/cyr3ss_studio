# Shifting triangular field around Instagram — 2026-10-31

The user clarified that the reference mesh surrounds the logo, and that the containing cylinder should be difficult to distinguish. The previous triangle overlay on the Instagram surface is therefore disconnected from the runtime; particle sheen remains. InstagramLattice.js and its standalone test remain as unused source, not an active render layer.

InstagramInstallation now renders an open cylindrical triangle field, 96 radial × 32 height segments (6,144 triangles), with barycentric anti-aliased edges. Triangle interiors are transparent; the prior solid Fresnel wall, broad lines and continuous outline are removed. No rings, floor points, text or button were reintroduced.

An animated spatial noise mask reveals and fades irregular islands of wire. A slower light wave changes blue/cyan intensity. The surface breathes radially by at most 1.8%; upper and lower edges fade out. The existing bottom-up assembly is applied to the lines only. Clock-based changes freeze for a hidden tab; uMotion disables animation in reduced-motion mode. Speed, thickness, three local vortex zones and interaction of the particle logo remain.

Tests: validate-instagram-flow.mjs passes; validate-instagram-installation.mjs additionally checks triangle count, independent barycentric corners, finite attributes and non-writing transparent depth. Production bundling is checked separately. Tests do not execute GLSL or establish visual fidelity. Visual GPU verification remains outstanding due to previously recorded local browser access limitations.


Floating/opacity update: alpha multiplied by .45, with a lower discard threshold to preserve soft fades. Geometry now has slow radial waves, small height-dependent twist, lateral undulation and vertical ripple. All use smooth position-based functions without an angular seam, and all deformations are multiplied by uMotion. No changes to logo particles, interaction or rotation. Visual verification remains outstanding.


Field-with-haze update: default presentation returns to field at scale .9. No capsule, base, indicator or projector is allocated. A faint noise-modulated veil (alpha <= .012 per surface) preserves a soft cloudy atmosphere on the same mesh; this is not the physical refraction/blur of the removed glass. Wire opacity and floating geometry remain unchanged. Capsule remains available explicitly. Visual verification outstanding.
