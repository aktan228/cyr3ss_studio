/**
 * Global Configuration & Design Tokens
 * All tunable parameters are isolated here for zero-friction client changes.
 */
export const Config = {
  // Brand Color Palette
  colors: {
    bg: '#000000',
    cyr3sBlue: '#0088ff',
    cyr3sCyan: '#00d2ff',
    cyr3sDeep: '#002b5c',
    stoneDark: '#12161f',
    stoneEdge: '#262f3d',
    white: '#ffffff',
  },

  // State Machine Stages
  stages: {
    LOADING: 0,
    FIRST_LIGHT: 1,
    ASSEMBLY: 2,
    HOME_PLANET: 3,
    BUILD: 4,
    INTELLIGENCE: 5,
    AUTONOMY: 6,
  },

  // Camera Settings
  camera: {
    fov: 45,
    homeOrbit: { pitch: -0.12, yaw: 2.15, roll: 0 },
    near: 0.1,
    // Corner-positioned M81 and its extended dust reach beyond the old 200-unit limit.
    far: 600,
    position: { x: 0, y: 0, z: 6 },
    damping: 0.05,
  },

  // Scene optics. Keep the original exposure and the HUD independent.
  optics: {
    edgeSmoothing: 0.88, // 0..1, at the actual render resolution
    bumpIntensity: 1.16, // multiplier of the authored scales, 1 = original
    motionBlurMs: 4.5, // effective exposure, independent of frame rate
    chromaticAberrationPx: .36, // max per-channel shift at the edge, CSS pixels
    atmosphereBlur: .55, // extra mip bias for distant vapour in fast flight
  },

  // Interactive Controls & Rotation
  controls: {
    autoRotate: false, // Turned off by default as requested!
    autoRotateSpeed: 0.001,
    dragSensitivity: 0.004,
    damping: 0.06,
  },

  // Performance Limits
  performance: {
    maxPixelRatio: 2, // Cap at 2 to preserve GPU on 4k/Retina screens
  },
}
