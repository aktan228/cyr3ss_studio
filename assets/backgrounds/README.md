# M81 / Bode's Galaxy background

Source: https://esahubble.org/images/heic0710a/
Download: https://cdn.esahubble.org/archives/images/publicationjpg/heic0710a.jpg
License: CC BY 4.0, https://esahubble.org/copyright/

Credit: NASA, ESA and the Hubble Heritage Team (STScI/AURA). Acknowledgment: A. Zezas and J. Huchra (Harvard-Smithsonian Center for Astrophysics)

The downloaded photograph is preserved as `m81-hubble-original.jpg`. The current website uses a 3072×2064 WebP at `public/textures/space/m81-hubble-depth-v2.webp`. The older 2048px `m81-hubble.webp` is retained as a previous version. The full image credit and source link are in the clearly labelled M81 / SOURCES disclosure below the header. This is an artistic 3D interpretation, not a scientific reconstruction or astronomical simulation.

Previous gold-shell ImageGen assets are retained here as unused design drafts. They are not used by the current site.

The hybrid disk has a photographic relief surface, three separated transparent dust strata (two emissive, one absorbing), up to 12,000 stars distributed by the image's arm brightness, and 1,600 bulge stars with depth around the nucleus. Compact stars have individual sizes and brightness. The core's photographic exposure is reduced to preserve structure, with a separate soft glow.

The disk is inclined by 0.62 radians and rotates in world space at 0.0075 radians/second (about 0.43 degrees/second), slower than the preceding flat-image version. The galaxy stays at a fixed world position for camera-driven parallax. Its position and scale adapt to portrait viewports. The mobile draw range is capped at 7,600 galaxy stars. Rotation and dust motion pause in hidden tabs and when reduced motion is requested, preserving the current angle. The background shares the existing render loop and Eclipse intro reveal. `dispose()` releases its meshes, geometry, materials and texture.
