# Glass capsule presentation — 2026-10-31

User requested option 1 after trying the projector. Active presentation is now `INSTAGRAM_PRESENTATION='capsule'` in InstagramInstallation.js. Other options are `'projector'` (previous variant) and `'field'` (no base/device). Only the selected device is allocated. The earlier `{projector:false}` override is retained for the field-only test.

InstagramCapsule has a closed rounded glass profile with approximately .04 wall thickness, created as one lathed mesh. FrontSide normals point outward on the exterior and inward on the interior. MeshPhysicalMaterial uses transmission .98, IOR 1.33, roughness .1 and attenuationDistance 12. A subtle additive reflection layer makes the sides readable, including a moving arrival gleam. A graphite bevelled base and small blue indicator complete the device. No projector light volume or bright arc rings. The existing floating triangle field is scaled to .9 to fit inside the vessel; logo geometry and behaviour are unchanged.

Appearance follows existing reversible assembly and freezes through the shared time/motion path. All owned resources are disposed. This adds physical transmission rendering cost; mobile performance and glass appearance have not been measured.

Validation: validate-instagram-capsule.mjs checks default selection, absence of projector allocation, finite geometry, inner/outer normal directions, transmission configuration, reversible appearance and exactly-once disposal. Projector, field-only and input/state tests also pass. Production bundling is checked on installation. Visual GPU verification remains outstanding because of the previously recorded browser access limitation. No screenshot or visual-match claim.

Previous projector version is backed up under .migration-backups/before-instagram-capsule-20261031/. To compare, change the presentation constant and rebuild.
