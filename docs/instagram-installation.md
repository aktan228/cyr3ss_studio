# Instagram installation — 2026-10-31

The previously simultaneous cylinder/rings/grid reveal is replaced by an ordered, reversible assembly owned by InstagramInstallation. The logo sampling, thickness, .48 rad/s rotation, three vortex zones and speed colour are retained.

Target assembly progress is smoothstep(navigation.progress, .9, .999), following the final journey leg. Its actual progress approaches the target at .5 units/second in either direction: a complete build takes at least two seconds, while stopping mid-approach retains the corresponding partial stage. No independent animation loop or timers. Reduced motion jumps to the target without assembly animation. Hidden documents stop updates.

Stages overlap: floor 0–.25; lower arcs .08–.38; upper arcs .18–.56 and upper lift .18–.66; shell .42–.8; logo .64–1. Floor wave reveals a dot grid and a subtle additive base halo. Ring arcs reveal along their length, converge in angle/scale, and carry a slow light impulse. The upper ring rises from the lower plane. A shader clips the shell above a rising scan band. A small shell-light response follows procedural vortex/flow activity, not a full physical light or wall collision model. A deterministic external dust field uses 240 points / 120 narrow.

Particles are hidden before their assembly stage. The existing HTML contact and pusher become interactive at final arrival and complete assembly. During departure the installation remains allocated and visible until disassembly reaches zero, reversing the same transforms; navigation targets and camera paths were not changed. The current two-second assembly may finish after an immediate camera jump, which avoids an instant reveal.

Tests: validate-instagram-installation.mjs checks stage ordering, exact forward/reverse stage symmetry, visibility endpoints, finite transforms, narrow dust budget and disposal of each owned resource. validate-instagram-flow.mjs covers delayed contact, particle visibility, existing pointer behaviour, immediate reduced-motion build/removal, hidden tab and departure. Production Vite build passes with its existing chunk-size warning.

Visual GPU verification is still outstanding. These Node tests use real Three geometry/material objects but mock compute and do not compile GLSL or assess visual quality. Previously encountered IAB localhost access and Firefox browser-policy support limitations remain recorded in the TODO. No FPS claim, publication or push.


Superseded by user request 2026-10-31: the installation now contains only the transparent shell. Both arc rings, base/halo, dot grid and decorative dust are removed. Contact markup, captions, button and associated CSS/controller references are removed. The Socials scroll hint is hidden; site navigation remains. Shell reveal runs over assembly 0–.65, particles .4–1. Existing two-second reversible tracking and reduced motion remain. Tests updated and passing; visual GPU validation outstanding.
