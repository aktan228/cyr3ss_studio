# Contact with globe — 2026-11-15

The CONTACT panel uses the user's supplied ContactWithGlobe composition:
centered title, contact column with an interactive rotating wireframe globe,
and a rounded form card with dotted separator and Name/Company/Email/Message.
It fills the viewport and slides in from the right in 0.7 seconds with the
efem-studio ProjectsDrawer easing, sliding back out on close/Escape. The palette
uses the site's dark blue and cyan colors. The Contact badge and header breadcrumb
are removed. Card radius is 6px and input/button radius is 4px. The existing confirmed
Instagram profile replaces example email addresses and phone numbers. No
unconfirmed contact details or response-time promises are displayed.

## Integration

- React/TypeScript components live in `src/components/ui/contact-with-globe.tsx`
  and `button.tsx`; `src/lib/utils.ts` supplies `cn`. `components.json` configures
  shadcn's aliases to the existing `@` → `src` Vite alias. No new app scaffold is
  necessary; the repository already includes React 19.
- Tailwind's Vite plugin compiles `src/UI/contact-tailwind.css`. Theme/utilities
  are imported without Preflight so the Three.js HUD and existing controls keep
  their styles. The contact-specific CSS remains in `src/UI/contact-panel.css`.
  Setup follows [Tailwind's Vite integration](https://tailwindcss.com/docs/installation/using-vite).
- `npm run typecheck` checks the new TSX code with `tsconfig.json`.
- Motion provides the reference's entry animations; Radix provides the separator
  and Slot-based button. Globe rendering uses `d3-geo` and `topojson-client`
  directly instead of the entire D3 bundle. The reference's displayed
  wireframesolid variant is adapted with a correctly clipped orthographic
  projection; unused city-tour/map-morph features are omitted.
- World atlas 110m data is bundled locally from `world-atlas`, with its license
  copied to `public/licenses/world-atlas-LICENSE.txt`. No runtime CDN is needed.
  Projection API: [D3 documentation](https://d3js.org/d3-geo/projection).

## Form and lifecycle

The existing native dialog, live form element, validation, submit handler and
draft remain intact. A lazy React bridge mounts the visual layout and moves
that same form element into a slot. This preserves listeners, entered values
and focus instead of replacing the working submission flow. Hover/focus can
preload the visual chunk; failed imports leave the original form usable.

The globe rotates only while the modal is open and the graphic is visible.
Animation pauses in hidden tabs, during pointer drag and for reduced motion.
Pointer capture supports dragging, arrow keys support keyboard rotation, and
ResizeObserver keeps the projection sized correctly. Its animation updates SVG
paths through refs rather than rerendering the React tree every frame. Closing
the modal disables rotation; destroy unmounts React and releases observers/RAF.

Company is optional, limited to 120 trimmed characters, and is preserved by
`/api/contact` storage and optional Telegram notifications. The other limits,
success/error states, timeout, duplicate-submit prevention, draft retention,
native focus trap, Escape/backdrop close and route input blocking are retained.

## Verification

- TypeScript and production build pass. Vite reports ignored `use client`
  directives in Motion/Radix and the existing large-chunk warning.
- `validate-contact-api` includes company type/length checks.
- Browser submission returns a ticket and the isolated QA JSON contains the
  matching company and message. QA Telegram credentials are empty.
- Desktop browser shows 177 country paths with no invalid geometry, supports
  keyboard rotation, and stops rotation on close. Escape restores CONTACT focus.
- `tools/sprint2-qa.html` also waits for the actual React layout/local atlas
  before testing modal camera handoff, input isolation, field validation,
  responsive widths, backdrop close and focus return.
- Browser fixture checks pass at 390×844, 320×568 and 844×390. A queued native
  close-event regression is also checked: rapid reopening must keep the card
  visible. Initial focus stays on the close control so mobile opening starts
  at the heading/globe rather than jumping down to the first form input.

No deployment or push is included. Physical-device FPS and reduced-motion
system emulation are not measured.
