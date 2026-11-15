# Sprint 2 — A4 / A6

## A4 — HOME asteroid flybys

World now creates `AsteroidFlybys`, replacing the active `ShipFlybys` layer.
It uses the downloaded Game Piggs models Asteroid 1a, 1e and 2a, already exported
to `public/models/intro/` (2200 triangles each, embedded PBR maps). Source blends,
intro scenery and the main three fractured asteroids are preserved. Existing
3D CREDITS include the authors.

A bounded pool of six rocks shares geometry and maps with independent fade
materials. Launch interval is 3.8 seconds (formerly 11); viewport crossing is
13.33 seconds (originally 20, accelerated together with rotation by 1.5× at the user's request; former ships took 2.4). Natural silhouettes, varied depth/size, slow rotation
and straight world trajectories replace engines and wakes. Rotation was subsequently
increased to 0.48/0.62/0.76 radians per second (one turn in about 8–13 seconds),
with alternating directions and axes mostly transverse to the launch view, so
the facets and silhouette visibly change. Flight speed and cadence are retained. Each trajectory
captures the camera frame at launch and remains fixed during orbit. Rocks
travel behind C3, fade at the ends of their 17.33-second lifetime, stop on route
departure, pause in hidden tabs/modals and disable for reduced motion. No new
render loop, dependency or asset export is needed. Failed decorative downloads
do not block HOME. `destroy()` releases resources, including late arrivals.

## A6 — contact form

CONTACT in the header opens a native modal dialog. Name is optional (80 max),
email is required (254 max), message is required (5–5000 trimmed characters).
The form provides labels, autocomplete, inline errors, focus trapping, Escape,
backdrop/close button, focus return, status announcements and mobile scrolling.
An open form blocks journey wheel/keyboard/touch input. Opening during a flight
uses the existing inspection handoff to preserve the camera pose and progress.

`sendContactForm` sends JSON to `/api/contact`, times out after 15 seconds,
preserves validation/rate-limit status and rejects malformed success responses.
Duplicate submission is disabled while awaiting a response; inputs are read-only
during the request. Failure keeps the draft; success clears it after the API
returns a ticket. The UI exposes no backend details or fake success state.

The existing backend now validates field types/lengths/email and returns 503
when persistence fails. Default file storage and optional Telegram integration
are retained. `LEADS_DATA_DIR` supports isolated test storage. Deployment must
route `/api` to this backend and provide persistent writable storage. No live
Telegram notification, publication or push is part of this work.

## Verification

- `node tools/validate-asteroid-flybys.mjs`: bounded pool, cadence, slow crossing,
  four aspect ratios, orbit independence, departure, hidden-tab/modal pause,
  reduced motion, lifetime and resource cleanup.
- `node tools/validate-contact-api.mjs`: input types and limits, request payload,
  success, validation errors, 429, offline and malformed-response handling.
- Backend API suite uses a local server with separate QA storage and empty
  Telegram credentials. Browser form submission returns 201 and a ticket; the
  matching message is present in that isolated file. No real message is sent.
- Existing intro-assets, three-asteroids and journey-flight validators pass.
- `tools/sprint2-qa.html` embeds the actual site and checks loaded models,
  HOME activity, no-snap camera handoff, blocked modal input, viewport overflow,
  inline validation, backdrop close and focus return. It sends no messages.
- Browser checks pass at desktop size, 390×844, 320×568 and 844×390. Escape
  returns focus to CONTACT. Stopping the local backend produces an error state
  while preserving the entered draft. No new shader/WebGL errors were observed;
  network errors during the intentional offline check are expected.
- Production build passes with the existing Lucide and large-chunk warnings.

Physical-phone FPS and actual email/Telegram delivery are not measured.
