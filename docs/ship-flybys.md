# HOME ship flybys

Two miniature ships follow parallel straight diagonal lanes above/left and below/right of the HOME planet and its C3 badge, matching the user's sketch. The wake follows the same straight path; ship bank stays constant. Ship dimensions and engine/wake width were halved on 2026-10-30. Viewport crossing takes 2.4 seconds (1.5x the previous speed). First launch: 2.2 seconds after HOME is ready. Subsequent launches: every 11 seconds. Both hulls use red, yellow and blue, distributed differently across their materials and baked panels.

The camera frame and lane dimensions are captured at launch. An active flight is never repositioned, resized or rotated to match subsequent camera movement. Users can turn and follow it beyond the original viewport: the same straight world trajectory continues for 8 seconds, with a final 0.8-second fade. The blue wake lasts up to 1.05 seconds and stays on the trajectory; only the ribbon width faces the current camera. Perspective naturally shortens the trail when looking along its direction. Returning HOME creates future flights in the current view. Leaving HOME cancels ships immediately.

Implementation: `src/Experience/World/ShipFlybys.js`, owned and updated by `World.js` in the existing render loop. The decorative GLBs load independently of the main scene loader; an unavailable ship does not block HOME. There is no second canvas, render loop, audio, or added dependency. Geometry buffers are reused for the wake. Navigation hides the effect immediately; hidden tabs pause it; reduced motion disables it. `destroy()` releases models, maps, wake geometry and materials.

The models remain the original GLBs; hull recolouring is applied at runtime. Existing texture detail is retained. Material fill applies only to ship shaders and does not change scene lighting. Change `SHIP_STYLES`, `FLYBY_INTERVAL`, `FLIGHT_DURATION` or `TRAIL_LIFETIME` in the module to tune the effect.

## Asset source

Author: cortiz2894 / cortizdev. Project: [Ship Selection Page — Laser Drift: Neon Blast](https://github.com/cortiz2894/ship-selection-page).

Pinned upstream commit: `0d6c9ed2e8610750a42424ce2d13cde0b24a632d`.

- `public/models/ships/rnch01.glb`: upstream `public/glb/rnch01.glb`, SHA-256 `3180808e829a4bdde6af1c2151ed097d500b7dbac9764e42c250f9f65318005c`.
- `public/models/ships/ship-eta-2.glb`: upstream `public/glb/ship-eta-2.glb`, SHA-256 `66abbc02bb52ca9f31d1ed108f8849e7958377990434746d349372eb4fd3f28d`.

Upstream README describes learning use and has no standalone LICENSE file at this commit. This attribution does not grant additional rights. Only the two requested models were imported; upstream React components, audio and branding were not imported.

## Validation

`node tools/validate-ship-flybys.mjs` checks alternating launch cadence, wake lifetime/buffer reuse, finite geometry, navigation cancellation, hidden-tab pause, reduced motion, four viewport proportions and disposal. `npm run build` validates the application bundle. Visual checks use the actual scene and both loaded GLBs.

## Passing stars throughout the site

`PassingStars.js` adds sparse moving stars in HOME, the asteroids, SOCIALS and the travel between them. It uses the existing render loop and a fixed pool of 12 stars (8 on narrow screens), with two draw calls: short fading world-space line tails and small luminous heads. New stars appear about every 1.5–2.4 seconds at varied depths of 55–90 world units and fade in/out. No additional media or dependencies are required.

Each star captures an origin and velocity on spawn. Camera turns, orbit inertia and section travel never steer or reanchor an existing star. It stays trackable outside its original viewport until its 5.5–7.5-second lifetime ends. Near-camera fading prevents bright clipping during travel. Hidden tabs pause the simulation; reduced motion disables the decorative layer. `destroy()` frees both geometries and both materials.

`node tools/validate-passing-stars.mjs` verifies world-space velocity while the camera turns and travels, activity in non-HOME sections, expiry, buffer reuse, hidden-tab pause, reduced motion and disposal. The ship checks also cover half scale, 1.5x crossing speed and camera-independent flight frames.
