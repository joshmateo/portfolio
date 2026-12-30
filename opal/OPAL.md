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

- `structural.css` in `@layer opal`: box-sizing reset, .sr-only, [hidden], [inert], :focus-visible ring via --focus-ring, reduced-motion kill-switch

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

## Escape hatches

- A site's labs/ routes and [data-unmanaged] subtrees are skipped by literal-color and infinite-hover checks only. They are never skipped for a11y, alt, noopener or reduced-motion.

## Tools

- node opal/tools/headless-lint.mjs: leak check for opal/** CSS and JS
- node opal/tools/contract-check.mjs <css...>: site tokens vs contract.json (warn in dev, fail when CI=true)
- node opal/tools/scope-guard.mjs <opal|site|lead>: git diff must stay inside the role's owned paths
- node opal/tools/gen-doc.mjs [--check]: regenerates OPAL.md from manifest.json, enforces under 200 lines
- npm run opal:check: unit tests, lint, doc check, Playwright fixture + Axe
- npm run audit: everything a quality audit needs, deterministically

## Graduating a pattern from a site into opal

1. Pattern proven on a site. 2. Add primitives/<name>/{name.js,fixture.html} and a spec. 3. Add it to manifest.json and run gen-doc. 4. Rewire the site to data-* hooks and delete the local copy. 5. Run opal:check plus the site's gates. 6. Tag a release and bump the site's pinned copy.
