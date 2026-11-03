# Asteroid Explore panel

All three asteroid Explore buttons open the same native HTML modal with the
current asteroid number and placeholder Lorem ipsum content. The scene remains
visible behind a blurred backdrop. Close using the cross, Escape, or backdrop;
native dialog focus returns to Explore. Panel wheel/keyboard/pointer events do
not reach the window's journey controls. Opening cancels camera angular inertia
and holds navigation at the current progress.

The background uses the site's existing M81 image. WaterRipple implements a
second-order wave height field in three half-float render targets, informed by
https://github.com/cortiz2894/mouse-effects/blob/main/src/components/water-distortion/ripple-effect.tsx.
The implementation is vanilla Three.js, using the existing Experience Time tick;
it adds no dependency or independent animation loop. A normal gradient refracts
the background, separates color channels slightly and adds cold specular light.
HTML text stays readable above the background.

Pointer strokes and taps inject aspect-correct disturbances. The simulation
runs at a fixed 60 Hz with at most 3 steps per shared tick; targets are capped
around 512 pixels on their widest axis. Rendering runs only while open and the
document is visible. Closing clears the height field. Reduced motion skips the
effect and entrance animation, leaving the static image and full content.
Initialization failure keeps the HTML/CSS fallback. Destroy releases render
targets, texture, materials, geometry, renderer, listeners and tick subscription.

2026-11-04: staging production build and expanded hologram validation passed
for all four open callbacks at 1440x900, 823x886, 390x844, 320x568, 844x390.
Installed project checks and browser verification are recorded in AGENTS.md.

Installed verification: validate-hologram, validate-three-asteroids,
validate-approach and production build passed. Browser checked ASTEROID 01/04,
visible refraction following pointer drag, Escape/cross/backdrop closing, focus
restoration and journey isolation during modal wheel input. Mobile 390x844 and
desktop 1440x900 were checked; no horizontal modal overflow. GLSL compilation
error from an initially reserved local name was corrected and no new shader
errors appeared. Existing optional /api/health reports backend offline; this
feature has no API dependency. Reduced-motion paths are implemented, browser
OS preference was not toggled. No real-device FPS claim.

2026-11-04: asteroid 04 removed from the runtime and route. Only three
Explore panels remain; ASTEROID 03 leads directly to Instagram.
