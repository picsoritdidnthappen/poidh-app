# Christmas Theme Changes (`xmas-theme` branch)

A new `xmas` theme was added to poidh-app as a **reskin only**: no layout,
functionality, wallet, transaction, auth or API changes. No new dependencies,
no external scripts, no external network requests. All animations are pure CSS
and disabled under `prefers-reduced-motion: reduce`. The existing
light/dark/cyber themes are untouched and keep working as before.

## Files changed

### `src/context/ThemeContext.tsx`
- Extended `Theme` with `'xmas'`; `applyTheme()` now also toggles an `xmas`
  class on `<html>` (and keeps toggling `dark` for it, since the Christmas
  palette is a dark green/red variant).
- Cycle order is now light → dark → cyber → xmas → light; `xmas` is accepted
  from and persisted to the existing `localStorage['theme']` flow.
- Mounts the `Snowfall` overlay while the xmas theme is active.

### `src/components/global/Snowfall.tsx` (new)
- Pure-CSS/CSS-animation snowfall overlay for the xmas theme: 16 inline
  `<svg>` snowflakes falling on a fixed layer with a `@keyframes` fall + drift
  animation. `pointer-events: none`, low opacity, zero external assets,
  deterministic markup (no hydration mismatch). Hidden entirely under
  `prefers-reduced-motion: reduce` (rule lives in globals.css).

### `src/styles/globals.css`
- Added an `html.xmas { ... }` override block following the existing
  `html.cyber` pattern: green/red palette via `--poidh-red` / `--poidh-blue`,
  new `--xmas-*` variables (green, red, gold, cream), dark pine body
  background, card/border/text/toast/MUI/scrollbar/focus surfaces, bounty
  gradient and border-box recolors, plus `--cyber-accent*` remapping so
  components keyed off those variables (logo, switches) stay in-palette.
- Snowfall keyframes + overlay styles with
  `@media (prefers-reduced-motion: reduce)` opt-out.
- Gentle wobble animation for the Santa hat, also disabled under reduced
  motion.
- xmas variant of `.feed-comment-body` and `.poidh-funding-gradient`.

### `src/components/global/DarkModeToggle.tsx`
- Added a stroke-based snowflake line icon (same 1.5 stroke weight, 24 viewBox
  and `currentColor` as the existing sun/moon icons).
- The toggle now shows the snowflake icon when the current theme is `cyber`
  (i.e. the next click switches to `xmas`) and labels the next theme correctly
  in the cycle, including the new `switch to xmas mode` step.

### `src/components/global/Logo.tsx`
- Now reads the theme and, only in `xmas`, overlays a small inline-SVG Santa
  hat (tip, pompom, brim) perched on the dot of the "i", with a gentle CSS
  wobble. The logo renders exactly as before in every other theme.

### `src/components/global/GameButton.tsx`
- Added a `GiftBox` component: an inline-SVG wrapped gift box (green box/lid,
  red ribbon + bow, gold knot) used as the floating "create bounty" button in
  the xmas theme, including a pressed variant for the existing hover state.
  Click handling, sizing and the `.button` normal/press class behaviour are
  untouched; `PlainGameButton` also shows the gift box so the open-form state
  stays consistent.

### `src/app/layout.tsx`
- The early anti-flash inline theme script now accepts `'xmas'` from
  localStorage and applies the `xmas` class (alongside `dark`) before
  hydration, matching `applyTheme()`.

### `src/components/feed/WelcomeToPoidh.module.css`
- Added `html.xmas` variants for the welcome modal paper (pine gradient) and
  its primary buttons (festive red), mirroring the existing cyber rules.

### `src/app/privacy/page.tsx`
- Documentation-only: the theme cookie description now lists the xmas theme.
