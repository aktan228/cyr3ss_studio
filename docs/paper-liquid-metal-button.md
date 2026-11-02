# Liquid Metal Button / React + Paper integration

The supplied guide contained the interaction/ripple tail and usage example;
the preceding shader/state implementation was missing. This implementation
recreates those layers with the official @paper-design/shaders Liquid Metal
fragment shader and ShaderMount. It does not claim to be the original paid
component source.

src/components/ui/liquid-metal-button.jsx exports LiquidMetalButton with label,
viewMode ('text' or 'icon'), href, radius (default 10), className, ariaLabel and
onClick and an optional Lucide icon. A href renders a semantic link; otherwise it renders the button from
the guide. Refs, dimensions/ResizeObserver, hover/focus/pressed state, 3D tilt,
translateZ(25px), .6-second click ripples, animated metal shader, and disposal
are implemented. Labels/icons use lucide-react (Instagram glyph constructed
with its createLucideIcon; that version has no stock Instagram brand icon).
clsx and tailwind-merge compose the className. No context provider or external
image is required by this shader configuration. Demo includes text/icon modes.

The site's main Three.js runtime remains independent. UI/LiquidMetalButton.js
lazily loads React/ReactDOM/component only at completed SOCIALS. The root is
hidden and React content unmounted on departure, disposing ShaderMount's GPU
resources and observers. A static semantic link covers failed lazy loading;
blue chrome CSS covers unavailable WebGL2. Shared-media reduced motion sets
shader speed to zero and suppresses tilt/ripples. Paper automatically pauses
on hidden documents. Shader rendering is capped at 140000 pixels / min DPR 1.5.

Current theme: blue/cyan metal, radius 10px, 202×56 (46 high in low landscape),
Instagram link opens the confirmed https://www.instagram.com/cyr3s_com/ with
noopener noreferrer. Vite @ alias points to src for the guide's usage import.

Dependencies are pinned in package.json / package-lock.json: clsx,
lucide-react, tailwind-merge, @paper-design/shaders, react, react-dom.
Paper remains installed with its Apache-2.0 LICENSE and NOTICE.
Official reference: https://github.com/paper-design/shaders

Validation: production build compiles the widget into deferred chunks;
browser confirmed one ready shader canvas in SOCIALS, zero after leaving,
10px radius and keyboard focus. The text/icon demo runs two ready canvases;
a click produces a ripple. No console errors were observed. Main-project npm install/npm ls, installation regression and production build
passed. The build reports Lucide use-client warnings and the existing large
Three.js chunk warning. A locked Windows Rollup native file prevented npm ci;
regular npm install successfully restored dependencies without killing user
processes.
Rollback: .migration-backups/before-paper-react-button-20261103/.
