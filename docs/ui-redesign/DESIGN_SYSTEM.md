# Hybrid Premium Design System

## V2 workspace patterns

Host.css styles dense management forms and review lists. CompilerWorkspace.css adapts the explorer, tabbed textarea, isolated preview and status bar. Custom Button, Avatar and Badge classes retain primitive styling. Use native modal focus management, visible focus outlines, text status and labelled rows for narrow standings. [Review the screenshots](final-screenshots/).

Keep the textarea. A separately approved Monaco experiment would mount through a React effect behind a second dynamic import. Dispose models, listeners and the editor on challenge change. Follow [Monaco ESM guidance](https://github.com/microsoft/monaco-editor/blob/main/docs/integrate-esm.md) and [Vite worker chunks](https://vite.dev/guide/features.html#web-workers) for same-origin editor, HTML, CSS and JS/TS workers. Test emitted URLs under the unchanged production CSP. Measure transfer, startup, memory and input latency. Require keyboard escape, screen reader and mobile fallback, clipboard and drag policy parity, theme switching, identical file projection, socket timing and submission semantics. No Monaco installation or measurement occurred.

**Status:** Phase 3C.1 foundation implemented. Existing application pages remain on their legacy CSS.

## Direction

Use a dark-first, quiet interface with neutral surfaces, indigo as the primary action/focus accent, Geist for interface text, and JetBrains Mono for code, timestamps, identifiers, and editor chrome. Make light, dark, and system themes available. Favor clear hierarchy and information density over decoration; use Lucide React consistently; keep motion minimal and non-essential.

## Foundations

### Color tokens

The dark and light canvas, surface, border, and text values below are implemented as tokens. `--color-primary` keeps the requested indigo starting value; action buttons use a theme-specific `--color-primary-action` so their foreground pair meets AA contrast. Semantic foreground pairs are also adjusted for legibility.

| Token | Dark candidate | Light candidate | Purpose |
| --- | --- | --- | --- |
| `--color-canvas` | `#09090B` | `#FAFAFA` | Showcase background |
| `--color-surface` | `#18181B` | `#FFFFFF` | Cards and inputs |
| `--color-surface-raised` | `#27272A` | `#F4F4F5` | Raised controls and menus |
| `--color-border` | `#3F3F46` | `#E4E4E7` | Dividers and boundaries |
| `--color-text` | `#FAFAFA` | `#18181B` | Main text |
| `--color-text-muted` | `#A1A1AA` | `#52525B` | Supporting text |
| `--color-primary` | `#6366F1` | `#4F46E5` | Primary accent token |
| `--color-primary-action` | `#818CF8` | `#4F46E5` | Accessible action background |
| `--color-focus` | `#A5B4FC` | `#4338CA` | Visible focus |

Semantic values are success `#10B981`, warning `#F59E0B`, error `#EF4444`, and information `#3B82F6` in dark mode. Light mode uses darker foreground variants (`#047857`, `#92400E`, `#B91C1C`, `#1D4ED8`) on the neutral light surface. The targeted contrast test verifies 14 text foreground/background pairs at 4.5:1 and six control-boundary/focus pairs at 3:1 or better. Disabled controls are identified by state and are not claimed as passing text contrast.

### Themes

- Apply `data-theme="light"` / `"dark"` to the document root. The preference picker offers dark, light, and system; system follows `prefers-color-scheme` changes.
- Default to dark with no preference. Persist only the `codeclash-theme` choice; keep it separate from authentication/role state.
- Set `color-scheme` consistently so native inputs and scrollbars match the selected theme. Test first paint to avoid a theme flash.

### Typography

- Interface: Geist (regular, medium, semibold; variable font where practical).
- Code: JetBrains Mono; preserve monospace sizing and tabular digits for timers and scores.
- Prefer self-hosted, licensed WOFF2 assets with bounded weights. This avoids relying on external font fetches and simplifies CSP review. Keep a system fallback stack.
- Existing code specifies JetBrains Mono in places but does not package it; existing global styles use multiple families and import Google Fonts. Replace these only after visual review.

### Spacing, shape, and layering

Implemented tokens include a 4 px spacing scale, typography from 12 px to 36 px, four radii, three shadow levels, focus color, z-index layers, 640/768/1024/1280 px breakpoints, and 100/160/220 ms durations. Reduced-motion rules disable animation and transition inside the showcase. Tokens are globally available; reset and component styles are scoped to `.ds-showcase` so legacy routes retain their existing CSS behavior.

### Components and interaction

Use existing `lucide-react` icons; remove duplicate icon usage only as components are migrated. Decorative icons should be hidden from assistive technology; icon-only actions require an accessible name and a semantic button.

The development showcase currently exercises these shared JavaScript primitives:

- Button, icon button, input, textarea, label, select, checkbox, card, badge, avatar, separator and tooltip.
- Native dialog and drawer primitives, plus a keyboard-operable dropdown menu.
- Alert, spinner, skeleton, empty state and error state; controls expose disabled and loading states where appropriate.

### Phase 3C.4 challenge components

Additional domain components for the participant challenge workflow live in `src/components/challenges/` and are built on the Phase 3C.1 primitives:

- `ChallengeCard` — challenge title, description, difficulty, status, deadline, reference preview, per-challenge level choice and join action.
- `ChallengeFilters` — search plus difficulty/level filters over API-provided challenge data.
- `ChallengeStatus` — active/ended participation status derived from the challenge deadline (display only).
- `DifficultyBadge` — difficulty chip rendered from API-provided challenge data.
- `ChallengeDeadline` — client-side countdown display (display only; deadlines remain server-enforced).
- `ChallengeReferencePreview` — accessible dialog preview of the challenge reference image.

These components reuse `Button`, `Badge`, `Card`, `Alert`, `Spinner`, `Dialog`, `Select`, `Input`, `Label` and `Avatar` from `src/components/ui/components.jsx` and the design-system tokens (`--color-*`, `--space-*`, `--radius-*`, `--font-*`).

Use native semantics and explicit labels first. Components must expose keyboard operation, visible focus, correct focus return for dialogs, and error associations. Keep destructive host actions confirmable and keep deadline and authorization feedback visible.

### Motion and reduced motion

Keep ordinary transitions short (roughly 100-180 ms) and limited to opacity/color/transform. Do not animate code, deadlines, grading states, or critical authorization feedback. Respect `prefers-reduced-motion: reduce` globally, and ensure the reduced-motion mode remains fully understandable.

## Compatibility evaluation

| Technology | Current state | Compatibility and constraints | Proposal |
| --- | --- | --- | --- |
| Tailwind CSS | Not installed. App uses Vite 7, React 19, and page-level CSS. | Tailwind's official Vite setup uses `tailwindcss` and `@tailwindcss/vite`; it is compatible with the current Vite/React application shape. A Tailwind reset/layer can conflict with existing global selectors and page styles if introduced wholesale. Static utility output does not require loosening script CSP. | Evaluate the current Vite plugin path in a later phase; introduce tokens and a controlled CSS entry point first. Keep migration incremental and retain focused CSS for editor/preview surfaces. Do not install during Phase 3C.0. |
| shadcn/ui | No generated components or primitive package is installed. `lucide-react` already exists. | shadcn/ui is a source-generation approach, not a runtime component package. Its Vite setup is compatible in principle; generated files can remain JavaScript to honor the no-TypeScript-migration constraint. Choose one supported primitive backend deliberately (Radix or Base UI where offered), and avoid shipping duplicate primitive systems. Primitive dialogs/menus must preserve keyboard/focus behavior and existing host actions. | Use only the selected primitives listed above. Review generated source and required runtime packages; do not run the CLI or install dependencies in this audit. |
| Monaco Editor | Not installed. `Compiler` currently uses a textarea. | Monaco can be integrated as ESM with Vite, but language/editor workers, worker URLs, bundle weight, startup, mobile usability, and existing clipboard/paste restrictions make it a non-drop-in change. Current production CSP has `worker-src 'self' blob:` and `script-src 'self'`; this may accommodate same-origin or blob workers, but the actual built worker path must be tested under enforced CSP. Never add `unsafe-eval`, broaden `script-src`, or change the preview sandbox to make Monaco work. | Keep the textarea until a scoped, route-lazy POC meets bundle, CSP, accessibility, mobile, clipboard-policy, draft/reconnect, and fallback acceptance. Monaco is optional, not a prerequisite for the redesign. |
| Geist / JetBrains Mono | Self-hosted variable Latin WOFF2 files are included under `linking/CodeClash/public/fonts/`. | Both font licenses are included under `linking/CodeClash/licenses/`. Fonts load from the same origin with a system fallback and do not add external font requests. | Implemented for the showcase. Existing legacy font-family rules remain unchanged until route migration. |

### CSP and source references

Current production middleware uses self-only scripts and an exact configured preview `frame-src`; it allows `worker-src 'self' blob:`. Inline styles remain allowed for existing views. Vite development/preview uses report-only CSP. UI work must not alter the executable-preview protocol or weaken either policy. Browser verification must exercise the real production policy.

Compatibility references consulted:

- [Tailwind CSS: Install with Vite](https://tailwindcss.com/docs/installation/using-vite)
- [shadcn/ui: Vite installation](https://ui.shadcn.com/docs/installation/vite)
- [Monaco Editor: ESM integration, including Vite](https://github.com/microsoft/monaco-editor/blob/main/docs/integrate-esm.md)
- [Vite: Features and web workers](https://vite.dev/guide/features.html#web-workers)
- Repository policy: [`contentSecurityPolicy.js`](../../Backend/unified/src/middleware/contentSecurityPolicy.js), [`HTTP_SECURITY.md`](../../Backend/unified/HTTP_SECURITY.md)

This evaluation is a compatibility assessment, not an installed-package proof or a production CSP test.

## Phase 3C.1 implementation and verification

- Tailwind CSS 4.3.5 and `@tailwindcss/vite` 4.3.5 use the official Vite plugin. Only the utilities stylesheet is imported; Tailwind Preflight is not enabled. Explicit `reset`, `tokens`, `base`, `components`, and `utilities` layers are defined.
- `lucide-react` remains the icon source. No shadcn/Radix package or additional primitive framework was added; native HTML controls and `<dialog>` cover this foundation.
- An external same-origin bootstrap script applies dark/light/system before React starts. Preference storage uses a dedicated key and does not inspect auth state.
- Frontend Node tests: **30 passed, 0 failed**. ESLint passed. Production build passed. Full and production-only npm audits each reported zero vulnerabilities.
- Browser verification passed at 390, 768, 1024, and 1440 px in both themes: no horizontal overflow, both local fonts loaded, system theme changes, menu arrow-key navigation, dialog/drawer focus and Escape dismissal, reduced-motion animation duration, and no uncaught page errors. Screenshots are in [`phase3c1-screenshots/`](./phase3c1-screenshots/).
- Baseline JS was 459,268 bytes and is now 459,271 bytes (+3). CSS was 58,163 bytes and is now 72,028 bytes (+13,865). Summing current build files gives 2,124,228 bytes, compared with the recorded 1,999,312-byte baseline (+124,916). Added output includes 110,168 bytes of self-hosted font assets, an 854-byte theme bootstrap, and the CSS/HTML changes. The showcase is removed from the production route/build through the development-only route condition. The remaining CSS increase is the scoped token, reset, primitive, and Tailwind utility foundation.
- Known limits: verification uses Chromium and the isolated showcase only. Existing legacy pages intentionally do not consume these tokens yet; this phase does not establish their redesigned contrast, keyboard, or screenshot acceptance.
