# Floating circular platform — 2026-10-31

The user requested a floating platform like the supplied reference: concentric stepped discs, a raised centre and a pale luminous channel. InstagramFloatingPlatform is attached beneath the current hologram, without captions or buttons.

The outer matte deck has radius 3.35 and a real recessed circular channel. The central dais radius is 1.62, with its top at local Y=-1.55 at rest. A narrow blue-white light sits on the inside channel wall; it does not create a separate floating halo ring. Matte material has subtle derivative-filtered grain. A small dark annular seam adds concentric detail. Five meshes share three materials, all released in destroy.

The platform floats with .035 vertical amplitude and .003-radian rocking; assembly reveal is reversible. The same shared clock/motion uniforms stop motion for hidden tabs and reduced motion. Existing Instagram particle rotation, vortices, field and haze remain. The lunar terrain group is lowered by 1.2 local units beneath the platform, preserving its geometry and detail while providing visible clearance.

Tests: validate-instagram-platform.mjs covers finite geometry, forward/reverse reveal, levitation, reduced-motion static pose and exactly-once resource disposal. validate-instagram-flow passes with the platform attached. Production bundling passes with the existing large-chunk warning. The tests do not execute GLSL or confirm visual similarity; browser/GPU verification and real-device FPS remain outstanding due to the previously recorded browser access limitation.

Backup before implementation: .migration-backups/before-floating-instagram-platform-20261031/.


HOME stone shader update: source planet material and actual map images now cover the outer and central discs. Materials/textures are cloned, images shared, wrapping isolated. Top UV is planar; side UV follows arc length/height. applyRockSurface adds mineral grain and derivative micro-bump; normalMap strength is multiplied by 1.2. Time-dependent radial pulses modulate crack emission and slightly vary roughness, using shared clock/motion/flow. Lunar ground, platform geometry and levitation are unchanged. Test checks image reuse, wrapping isolation, uniforms and texture disposal. Visual GPU quality remains unverified.


User correction: platform is neutral grey again, without HOME map or emissiveMap. Fine procedural grain, small derivative micro-bump and slow roughness waves create changing highlights. The actual HOME maps were moved to the lunar ground material. Existing shape, levitation and channel light remain. Tests updated and passing; visual verification outstanding.


Static deck correction: removed the animated roughness wave and the high-frequency derivative bump causing apparent texture swimming. Grey deck now has only low-contrast, object-space grain with pixel-footprint attenuation. Levitation and channel-light pulse are retained. Tests verify absence of deckPulse and the old bump. Visual verification remains outstanding.


Wide subdued reference update: outer deck, ring channel, seam and light wash expand together using platformOuterScale(FOV,aspect), retaining the central dais size. Fitting follows final arrival distance and is recalculated for viewport changes. Rings scale in local XY and cylinder/lathe in XZ. Projection tests require at least 95% horizontal viewport coverage at four aspect ratios. Texture variation is blended to 18% around a neutral grey, bump reduced to .0012, roughness .9–.94. The black recessed material becomes light grey with subtle emission, the channel light pale blue-white, plus a soft additive wash. Original PNG is unchanged; this is shader/material adjustment. Existing particle/terrain behaviour remains. Visual GPU verification outstanding.
