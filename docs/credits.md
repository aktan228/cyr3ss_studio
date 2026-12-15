# Credits inventory

> **Current status (2026-12-15, factual project decision):** The `Credits` button/link has been removed from the HUD and contact drawer, and `/credits`, `/credits.html`, `/model-sources.html`, and `/licenses/*` are actively blocked (`404` + `X-Robots-Tag: noindex, nofollow` + `robots.txt` `Disallow` + stripped from `dist/` during Vite build). Source files (`public/credits.html`, `public/licenses/*`, and this inventory) are intentionally retained in the repository as dormant code in case the decision changes.

The main HUD and contact drawer previously linked to `/credits` (and `/model-sources.html`) through `© 2026 CYR3S · Credits`. The standalone page does not load the 3D scene or require JavaScript.

The page records known creators, sources, modifications, and supplied license notices for imagery, models, globe data, shaders, typography and retained ship assets. Font author/license metadata was checked against the Google Fonts repository OFL files on 2026-11-15.

Run `node tools/generate-third-party-notices.mjs` after installing or changing dependencies. It collects the installed production packages from both lockfiles, preserves license/notice files verbatim, and falls back to a README license section where necessary. GSAP supplies a license URL rather than the complete terms; the credits page links there directly. The generator does not establish artwork permissions.

Before adding any asset, record its title, creator, original URL, license and modifications here and on the credits page; preserve its original notice. Do not invent permission based on a filename or a “free” label.

## Unresolved information

- Game Piggs readmes identify the creator but do not include complete license terms.
- Tatooine, Mercury, Commerce, Ice Planet Blink, retained Arnessk and the original C3 planet lack documented authorship/source/terms.
- Full upstream terms for cortiz2894's water ripple, hologram-particles and retained ship models are not recorded.
  - **Note (2026-12-15):** The internal draft sentence *"A complete upstream license has not been recorded in the project; usage terms still need confirmation."* was intentionally removed from the public `/credits` page under **Instagram particle hologram** so unfinished audit notes are not exposed in production. This item is **not resolved** — still verify upstream license terms before final release.
- Credit alone does not resolve missing permissions; obtain the original terms or choose assets with documented permissions before publication.
