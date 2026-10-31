# Triangular holographic surface — 2026-10-31

Added a transparent triangle-line surface on the existing Instagram geometry. The reference image was interpreted as a request for triangular structure on the logo itself, with a moving light sheen. Rings, floor points, button and contact text remain removed.

The same frame/lens/flash surface factory is used for both particle sampling and the overlay. TessellateModifier subdivides long edges; the combined non-indexed mesh has barycentric edge attributes for anti-aliased triangle lines. Current budgets: 25,816 triangles desktop, 21,072 narrow; one additional draw call. Lines are translucent and depthWrite is false; faces have zero opacity away from edges.

A one-time spatial bucket lookup binds overlay vertices to nearby particle offsets. The overlay uses the same livingOffset field and shared uniforms, fading near strong cursor displacement rather than exposing a rigid scaffold. This is an approximate attachment to nearby particles, not a dynamic triangulation of every particle. The lattice appears late in assembly, is hidden on departure and releases its geometry/material in destroy.

A cool moving light band runs across both the lattice and particle colour. It stops when uMotion is zero (reduced motion) or the hidden-tab clock is paused. Existing rotation, thickness, local vortex zones and speed-based colour remain.

Validation: validate-instagram-flow.mjs passes with the added overlay; validate-instagram-installation.mjs still verifies only the flask exists outside the logo. validate-instagram-lattice.mjs checks finite mesh attributes, barycentric topology, valid particle texture coordinates, shared uniforms, transparency and disposal for both budgets. Production bundling is checked separately. No GLSL execution, visual fidelity or mobile FPS claim: browser verification remains outstanding because of previously recorded browser access limitations.
