---
trigger: always_on
---

# Portfolio Design System & Creative Guardrails

`AGENTS.md` at the repository root is the single authoritative spec for `joshmateo.com`; this file only restates the non-negotiables an agent must never miss. When they disagree, `AGENTS.md` wins.

1. **Source-only repo:** edit `src/`, `public/`, `compiler/`, `opal/`, `build.mjs`; never edit or commit `dist/`. Run `node build.mjs` to validate all gates.
2. **Component-first HTML:** reuse `<ui-*>` components instead of copying raw markup.
3. **Token purity and layers:** no raw hex, `rgb()`, or undefined `var(--*)` in `src/styles/**`; route CSS inside `@layer layout` / `@layer components`; brand colors only inside their own case studies and `#architecture` layers `03 -> 04 -> 06`; sharp `0-3px` corners.
4. **Motion:** hover choreography plays once and settles (never `infinite` on hover); canvases pause off-screen; honor `prefers-reduced-motion`.
5. **Mobile carousels** declare `data-carousel="rail"`; split words use `white-space: nowrap`; adjacent sections share a single seam.
6. **Copy:** warm plain-English voice, **Article** (never "Essay"), zero em-dashes in site UI copy.
7. **Routes:** never rename or remove a published URL without `legacyFrom`; keep `robots.txt` rules as specified.
8. **Viewports:** `100dvh` with `100vh` fallback on full-viewport stages, `matchMedia` (not `clientWidth`) for JS breakpoints, and clean across all 10 `CRITICAL_VIEWPORTS` (`npm run test:a11y`).
9. **Opal boundary:** headless behavior is vendored from `joshmateo/opal` into `opal/` (`opal/.upstream.json`; read `opal/OPAL.md` first, never edit `opal/` locally — edit upstream in `joshmateo/opal` and bump via `npm run opal:sync -- <tag>`); no visual CSS in `opal/**`; opal has no theme or accent.
10. **Roles:** every primary agent acts as `lead` and routes to `builder` (modes `opal` / `site`) and `auditor` per `AGENTS.md` §5. Never touch `main` or push to `origin/main` unless the user says `deploy`.
11. **Preview gate:** check host and client first. On the Remote VM never emit `localhost` cards; deliver 2x Retina plates in `visual_preview.md` and pause for sign-off before any PR.
12. **Learning loop:** follow `AGENTS.md` §6 (gate, then catalog, then rule) and end every sub-agent report with `Discoveries:`.

### Learned Visual Constraints
<!-- Tier 3, purely visual only. One dated line per bullet. Shares the 15-bullet cap with AGENTS.md `### Learned Constraints`. -->
