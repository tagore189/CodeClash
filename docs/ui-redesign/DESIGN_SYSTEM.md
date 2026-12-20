# Hybrid Premium Design System Proposal

**Status:** Phase 3C.0 proposal only. No UI, styles, or dependencies were changed.

## Direction

Use a dark-first, quiet interface with neutral surfaces, indigo as the primary action/focus accent, Geist for interface text, and JetBrains Mono for code, timestamps, identifiers, and editor chrome. Make light, dark, and system themes available. Favor clear hierarchy and information density over decoration; use Lucide React consistently; keep motion minimal and non-essential.

## Foundations

### Color tokens

The following are candidate starting values, not verified contrast pairs. Validate every foreground/background combination with a contrast checker before approving the palette.

| Token | Dark candidate | Light candidate | Purpose |
| --- | --- | --- | --- |
| `--surface-canvas` | `#0B0D12` | `#F6F7FB` | Page background |
| `--surface-raised` | `#121722` | `#FFFFFF` | Cards, navigation, dialogs |
| `--surface-sunken` | `#1A2130` | `#EEF0F6` | Inputs, inset areas, code chrome |
| `--border-subtle` | `#30394A` | `#D8DEEA` | Dividers and control boundaries |
| `--text-primary` | `#F4F6FB` | `#111827` | Main content |
| `--text-muted` | `#A6B0C0` | `#4B5565` | Supporting content |
| `--accent-primary` | `#818CF8` | `#4F46E5` | Primary actions and active states |
| `--focus-ring` | `#A5B4FC` | `#4338CA` | Visible keyboard focus |

Define semantic `success`, `warning`, `danger`, and `info` foreground/background tokens independently from primary accent. Never use color alone to convey grading, connection, deadline, error, or authorization state. Meet WCAG 2.2 AA contrast targets: at least 4.5:1 for normal text and 3:1 for large text and meaningful non-text controls. Include hover, disabled, selected, and focus states in the measured palette.

### Themes

- Implement one token set with explicit `data-theme="light"` / `"dark"` and `"system"` resolved from `prefers-color-scheme`.
- Default to system only when no user preference exists; keep the chosen theme separate from authentication/role state. Theme persistence must not change token, session, or OAuth storage behavior.
- Set `color-scheme` consistently so native inputs and scrollbars match the selected theme. Test first paint to avoid a theme flash.

### Typography

- Interface: Geist (regular, medium, semibold; variable font where practical).
- Code: JetBrains Mono; preserve monospace sizing and tabular digits for timers and scores.
- Prefer self-hosted, licensed WOFF2 assets with bounded weights. This avoids relying on external font fetches and simplifies CSP review. Keep a system fallback stack.
- Existing code specifies JetBrains Mono in places but does not package it; existing global styles use multiple families and import Google Fonts. Replace these only after visual review.

### Spacing, shape, and layering

Use a consistent 4 px base spacing scale, moderate corner radii, restrained elevation, and clear borders rather than large glows. Keep challenge and monitoring screens dense enough to show deadlines, participant identity, grading state, and actions without hiding them behind decoration. Define overlays, menus and modal layers once so the editor, monitor and route layouts do not compete for z-index.

### Components and interaction

Use existing `lucide-react` icons; remove duplicate icon usage only as components are migrated. Decorative icons should be hidden from assistive technology; icon-only actions require an accessible name and a semantic button.

Build only the primitives needed by current workflows:

- Button, icon button, input, textarea, label, select, checkbox, badge and status indicator.
- Dialog/alert dialog for destructive confirmation and code-review surfaces.
- Dropdown menu for compact actions, Tabs for file/review panels, Tooltip only for supplementary information.
- Toast/inline feedback and consistent loading, empty, error, disabled, and success states.

Use native semantics and explicit labels first. Components must expose keyboard operation, visible focus, correct focus return for dialogs, and error associations. Keep destructive host actions confirmable and keep deadline and authorization feedback visible.

### Motion and reduced motion

Keep ordinary transitions short (roughly 100-180 ms) and limited to opacity/color/transform. Do not animate code, deadlines, grading states, or critical authorization feedback. Respect `prefers-reduced-motion: reduce` globally, and ensure the reduced-motion mode remains fully understandable.

## Compatibility evaluation

| Technology | Current state | Compatibility and constraints | Proposal |
| --- | --- | --- | --- |
| Tailwind CSS | Not installed. App uses Vite 7, React 19, and page-level CSS. | Tailwind's official Vite setup uses `tailwindcss` and `@tailwindcss/vite`; it is compatible with the current Vite/React application shape. A Tailwind reset/layer can conflict with existing global selectors and page styles if introduced wholesale. Static utility output does not require loosening script CSP. | Evaluate the current Vite plugin path in a later phase; introduce tokens and a controlled CSS entry point first. Keep migration incremental and retain focused CSS for editor/preview surfaces. Do not install during Phase 3C.0. |
| shadcn/ui | No generated components or primitive package is installed. `lucide-react` already exists. | shadcn/ui is a source-generation approach, not a runtime component package. Its Vite setup is compatible in principle; generated files can remain JavaScript to honor the no-TypeScript-migration constraint. Choose one supported primitive backend deliberately (Radix or Base UI where offered), and avoid shipping duplicate primitive systems. Primitive dialogs/menus must preserve keyboard/focus behavior and existing host actions. | Use only the selected primitives listed above. Review generated source and required runtime packages; do not run the CLI or install dependencies in this audit. |
| Monaco Editor | Not installed. `Compiler` currently uses a textarea. | Monaco can be integrated as ESM with Vite, but language/editor workers, worker URLs, bundle weight, startup, mobile usability, and existing clipboard/paste restrictions make it a non-drop-in change. Current production CSP has `worker-src 'self' blob:` and `script-src 'self'`; this may accommodate same-origin or blob workers, but the actual built worker path must be tested under enforced CSP. Never add `unsafe-eval`, broaden `script-src`, or change the preview sandbox to make Monaco work. | Keep the textarea until a scoped, route-lazy POC meets bundle, CSP, accessibility, mobile, clipboard-policy, draft/reconnect, and fallback acceptance. Monaco is optional, not a prerequisite for the redesign. |
| Geist / JetBrains Mono | Not currently packaged. Existing styles use Google Fonts imports and fallbacks. | External fonts are permitted by current CSP, but add network dependence and inconsistent font loading. Self-hosting requires assets and font license attribution review, not a security-policy relaxation. | Add only approved WOFF2 weights in a later dependency/assets change; no font download occurred during this audit. |

### CSP and source references

Current production middleware uses self-only scripts and an exact configured preview `frame-src`; it allows `worker-src 'self' blob:`. Inline styles remain allowed for existing views. Vite development/preview uses report-only CSP. UI work must not alter the executable-preview protocol or weaken either policy. Browser verification must exercise the real production policy.

Compatibility references consulted:

- [Tailwind CSS: Install with Vite](https://tailwindcss.com/docs/installation/using-vite)
- [shadcn/ui: Vite installation](https://ui.shadcn.com/docs/installation/vite)
- [Monaco Editor: ESM integration, including Vite](https://github.com/microsoft/monaco-editor/blob/main/docs/integrate-esm.md)
- [Vite: Features and web workers](https://vite.dev/guide/features.html#web-workers)
- Repository policy: [`contentSecurityPolicy.js`](../../Backend/unified/src/middleware/contentSecurityPolicy.js), [`HTTP_SECURITY.md`](../../Backend/unified/HTTP_SECURITY.md)

This evaluation is a compatibility assessment, not an installed-package proof or a production CSP test.
