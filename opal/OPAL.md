# opal v0.1.0

Headless behavioral primitives for personal sites: semantic HTML, ARIA, keyboard and focus mechanics, data-* state. No theme, no accent, no visual opinion.

Generated from `manifest.json`. Do not edit by hand.

## Rules

- Opal core code never writes class or style. It only writes data-* (state, value, index, total, opal hooks), aria-*, role, hidden, inert, tabindex and disabled (on its own created buttons).
- Opal CSS has no color, font, radius, shadow or filter values and no class selectors except .sr-only.
- Opal CSS may only read tokens listed in contract.json. Opal has no accent: sites own all color.
- Sites declare the layer order with opal first: @layer opal, tokens, base, layout, components, utilities;
- Primitives are ESM. Load with <script type="module"> and call the exported init(scope).

## Tokens (contract.json)

Required (site must define): `--bg`, `--bg-elevated`, `--ink`, `--ink-secondary`, `--ink-muted`, `--line`, `--line-strong`, `--focus-ring`

Defaulted (site may override):

- `--gutter`: `1rem`
- `--pad-x`: `var(--gutter)`
- `--max-w`: `72rem`
- `--nav-h`: `4rem`
- `--space-unit`: `4px`
- `--dur-base`: `200ms`
- `--ease`: `cubic-bezier(0.22, 1, 0.36, 1)`
- `--font-sans`: `system-ui, sans-serif`
- `--font-mono`: `ui-monospace, monospace`

## CSS

- `structural.css` in `@layer opal`: box-sizing reset, .sr-only, [hidden], [inert], :focus-visible ring via --focus-ring, dialog[data-opal="dialog"] modal/backdrop defaults, reduced-motion kill-switch

## Primitives

### toggle-group

Filter chips, view switchers, segmented controls (mode pressed) and tab strips (mode tab).

- Root: `[data-opal="toggle-group"]`
- Module: `primitives/toggle-group/toggle-group.js`
- Attributes, root: data-mode="pressed|tab" (default pressed), data-orientation="horizontal|vertical"
- Attributes, item: data-value (required), data-state="on" for initial selection, aria-controls (tab mode panel id)
- Writes, item: data-state=on|off, tabindex (roving), aria-pressed (pressed) or aria-selected + role=tab (tab)
- Writes, root: data-value, role=group|tablist, data-opal-ready
- Writes, panel: hidden (tab mode)
- Keys: Arrows per orientation, Home, End. Tab mode selects on arrow; pressed mode moves focus only.
- Event: `opal:change { value, item } (bubbles)`

### carousel-rail

Horizontally scrolling rails (snap and overflow are site CSS) that need accessible prev/next buttons and a position counter. Items should hold focusable content.

- Root: `[data-carousel="rail"]`
- Module: `primitives/carousel-rail/carousel-rail.js`
- Attributes, root: data-carousel="rail" (needs 2+ visible children), data-carousel-dock="<selector>" (put controls in a sibling-scope element, no counter), data-carousel-label="<noun>" (aria-label "Previous <noun>", default item)
- Writes, root: data-state=overflow|fit, data-index, data-total, data-opal-ready
- Writes, parts (created, style via [data-opal-part]): row, counter, controls, prev, next; dock target gets data-carousel-docked
- Writes, controls: hidden until the rail overflows; prev/next: disabled at the ends
- Keys: Native button keys (Enter, Space). Buttons scroll one item, smooth unless prefers-reduced-motion.

### dialog

Native <dialog> modal wrapper using showModal() top-layer focus containment, animated close delay, trigger/closer bindings, and light-dismiss fallback.

- Root: `dialog[data-opal="dialog"]`
- Module: `primitives/dialog/dialog.js`
- Attributes, root: id, data-close-delay="<ms>", closedby="any" (optional light-dismiss)
- Attributes, triggers: [data-opal-open="<id>"] (outside), [data-opal-close="<returnValue>"] (inside)
- Writes, root: data-state=open|closing|closed, data-opal-ready; resets dialog.returnValue to "" on close
- Writes, open triggers: aria-haspopup=dialog, aria-expanded=true|false
- Keys: Escape closes (honors data-close-delay once, second Escape closes immediately); native Tab trapping and focus restoration to trigger.
- Event: `opal:open { trigger } (bubbles)`
- Event: `opal:closing { returnValue } (bubbles)`
- Event: `opal:close { returnValue } (bubbles)`

### theme-toggle

Scheme/polarity toggle syncing root data-theme, button aria-pressed/data-state, OS prefers-color-scheme, and injected storage callbacks.

- Root: `[data-opal="theme-toggle"]`
- Module: `primitives/theme-toggle/theme-toggle.js`
- Attributes, button: data-light="<value>" (default "light"), data-dark="<value>" (default "dark"; "" removes data-theme)
- Writes, target (<html>): data-theme (removed when active value is "")
- Writes, button: aria-pressed=true|false, data-state=on|off, data-opal-ready
- Keys: Native button keys (Enter, Space).
- Event: `opal:theme { theme, isLight, matchesSystem, userInitiated } (bubbles on target)`

## Escape hatches

- A site's labs/ routes and [data-unmanaged] subtrees are skipped by literal-color and infinite-hover checks only. They are never skipped for a11y, alt, noopener or reduced-motion.

## Tools

- node opal/tools/sync.mjs <tag> | --check: vendor a pinned release from joshmateo/opal and verify zero local drift
- node opal/tools/headless-lint.mjs: leak check for opal CSS and JS
- node opal/tools/contract-check.mjs <css...>: site tokens vs contract.json (warn in dev, fail when CI=true or --strict)
- node opal/tools/scope-guard.mjs <role>: git diff must stay inside the role's owned paths from .agents/scope.json
- node tools/gen-doc.mjs [--check]: regenerates OPAL.md from manifest.json, enforces under 200 lines
- npm run check: unit tests, headless lint, OPAL.md sync, Playwright fixture + Axe

## Graduating a pattern from a site into opal

1. Pattern proven on a site. 2. Add primitives/<name>/{name.js,fixture.html} and a spec in joshmateo/opal. 3. Add it to manifest.json and run npm run doc. 4. Tag a release (e.g. v0.2.0) and run node opal/tools/sync.mjs v0.2.0 in consuming sites. 5. Rewire sites to data-* hooks, delete local copies, and run each site's gates.
