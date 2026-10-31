# Instagram particle flow — 2026-10-30

The existing WebGL renderer and GPUComputationRenderer are retained. Reference:
https://github.com/cortiz2894/hologram-particles (fluid pusher and spring return).
No Igloo code or assets were copied.

- Replaced constant radial cursor repulsion with a soft swept brush driven by actual cursor velocity. The brush carries particles along the gesture and adds asymmetric lateral and depth eddies. A stationary pointer supplies zero force.
- Pointer history is stored in world coordinates, then transformed to the current model space. Auto rotation therefore cannot manufacture cursor velocity or maintain an empty circle around a still pointer.
- Added independent seeded excursions along each particle's surface normal with swirling tangential motion and a smooth return. Cycles last 3–6 seconds, with different phases and speeds. Particles remain close to the surface for most of each cycle; the flight envelope is nonzero for 38% of a cycle and reaches its peak briefly. Its position and first derivative are continuous at the cycle boundary. A smaller curl field and independent oscillations keep the core moving. These are trajectories, not inter-particle collisions.
- Rest texture alpha stores the particle seed; a separate normal texture lets physics calculate the same visible positions as the vertex shader. Movement exists even without float render targets. Drag angular speed increases the excursion and circulation amplitudes and decays smoothly afterward.
- Auto rotation is .32 rad/s rather than .11 rad/s, approximately a 20-second turn. Added slight X/Z rocking; reduced motion disables both.
- Retained the damped spring return and bounded displacement. Reduced displacement glow to a subtle cool highlight rather than the previous HDR white-blue rim.
- Leaving the canvas, touch release, blur, navigation and a hidden tab clear interaction history. Reduced motion disables the field, stirring, auto rotation and continuing physics passes.

Validation: `node tools/validate-instagram-flow.mjs` covers stationary cursor while rotating, initial hover, swept movement, settling, stronger drag mixing, float-target fallback, reduced motion, hidden tab, navigation and disposal, including normal-texture disposal, shared seeds/normals and the faster automatic spin. `npm run build` checks production bundling; shader appearance still requires visual verification.

Visual/GPU shader verification remains incomplete: the in-app browser timed out connecting to the local preview; Windows Firefox automation was stopped because browser URL policy enforcement is unsupported. This test uses a compute stub to validate input/state handling; it does not claim to execute GLSL or validate the rendered appearance. Mobile FPS was not measured.
