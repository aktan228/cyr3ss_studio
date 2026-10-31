# Experimental Instagram projector — 2026-10-31

User approved option 2 (a small projector beneath the hologram), explicitly allowing a later rollback. The existing floating triangle field, particle logo, rotation, colour and input behaviour are unchanged.

InstagramProjector adds a compact graphite metal platform with a bevelled profile, top plate, recessed emitter and small indicator. A translucent additive cone begins at the emitter and fades out vertically around the lower half of the logo. Its view-angle fade suppresses hard side outlines. The emitter has a soft radial glow. This is a stylized light-volume mesh, not a volumetric lighting solver or a new scene light affecting planets.

The platform fades/rises slightly during the initial assembly; power follows after it. Both are driven by the existing reversible assembly progress. Light pulses use the shared time/motion uniforms, respecting hidden-tab pause and reduced motion. No captions, buttons or removed bright rings were reintroduced.

Rollback: set INSTAGRAM_PROJECTOR_ENABLED=false in InstagramInstallation.js to return to the floating-field-only appearance. Complete copies of modified pre-existing files are saved under .migration-backups/before-instagram-projector-20261031/. Turning off the option prevents allocation of the projector geometry/materials. New code is isolated in InstagramProjector.js.

Validation: validate-instagram-projector.mjs checks the default option, shared motion uniforms, finite geometry, reversible reveal, hidden endpoints and exactly-once disposal, including shared metal materials. validate-instagram-installation.mjs tests the field-only rollback option; validate-instagram-flow.mjs tests the complete default installation. Production bundling is checked separately. Visual GPU verification remains outstanding due to previously recorded browser access limitations. No mobile FPS or visual-match claim.
