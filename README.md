# Focus OS

A local-first, offline-capable personal productivity dashboard PWA. Zero backend, zero accounts, and zero external network requests.

Switch in one click between two architectural workspaces that share the same live timer, tasks, exams, and goals:

- **Departure Board** (default dark): Matte charcoal workbench (`#0F1115`) topped by a full-width `#FACC15` wayfinding deadline banner showing the next imminent exam and queued pills.
- **Klein Grid** (default light): Cool drafting-grid sheet (`#F9FAFC`) with crisp `4px` borders beside a full-height International Klein Blue (`#1D4ED8`) right-hand Focus Rail.

Both workspaces support independent Dark/Light theme inversion via the header toggle, persisted before first paint to prevent flashing.

## Modules

- **Pomodoro Timer:** Anti-drift `targetEndTime - Date.now()` engine (250ms tick + `visibilitychange` sync + reload persistence), `Focus` / `Short Break` / `Long Break` modes, automatic 4-session Long Break cycle, `1–120` min settings popover, Web Audio synthesized bell chime, `Space` keyboard toggle, local-midnight daily session counter, and a pinned-task Focus Link with one-click `Mark Done`.
- **Tasks:** Categorized under `High Priority`, `Medium Priority`, and `Low Priority` groups (empty buckets stay hidden), quick capture with labeled priority chips, double-click inline editing, one-click priority recategorization with GSAP `Flip` animation, pin-to-timer linking (completing or deleting a pinned task clears the link automatically), `Active` / `Completed` / `All` filters, and `Clear Completed`.
- **Exams:** Timezone- and DST-safe local-midnight countdowns, chronological auto-sorting, semantic urgency badges (`Today` / `1–3d left`, `4–7d left`, `>7d left`, `Passed`), inline add/edit, archive/unarchive, and delete.
- **Goals:** `Working On`, `Up Next`, and `Completed` status buckets, inline add/edit drawer with optional description and target date, discrete `0%`, `25%`, `50%`, `100%` milestone controls with completion bursts, and one-click status moves.

First-time loads show clean empty states with an opt-in **Load example data** button.

## Tech Stack

- **UI & Build:** Vite, React 19, TypeScript (strict mode + `noUncheckedIndexedAccess`), Tailwind CSS v4, `lucide-react`
- **Motion:** GSAP (`useGSAP`, `Flip`, `DrawSVGPlugin`, `ScrambleTextPlugin`, `SplitText`, `CustomEase`, `Physics2DPlugin`), respecting `prefers-reduced-motion`
- **Offline Fonts:** Bundled `@fontsource-variable/inter` and `@fontsource-variable/jetbrains-mono` (`tabular-nums` on timers, dates, counts, and milestones)
- **Persistence:** Single versioned `localStorage` key (`focus_os_state_v1`) with synchronous writes, `try/catch` guards, full runtime shape validation, value clamping, and clean fallback on corrupted data
- **PWA:** `public/manifest.json`, raster icons (`180×180`, `192×192`, `512×512`) + SVG icon, and offline-first `public/sw.js` (registered in production builds)
- **Tests:** Vitest (`src/lib/__tests__/core.test.ts`)

## Quick Start

```bash
npm install
npm run dev
```

### Scripts

```bash
npm run dev      # Start local dev server
npm test         # Run unit tests (Vitest)
npm run build    # Type-check and build production bundle to dist/
npm run preview  # Serve production dist/ locally (enables service worker)
```

### Desktop Install (PWA)

1. Run `npm run build && npm run preview`.
2. Open the local `http://localhost:...` URL.
3. Install via **Chrome → Install App** or **Safari → File → Add to Dock** for standalone offline desktop launch.

> Opening `dist/index.html` over `file://` will not register the service worker; serve over `http://localhost` or HTTPS.

## Project Structure

```text
focus-os/
├── public/
│   ├── icons/                # icon.svg, icon-192.png, icon-512.png, apple-touch-icon.png
│   ├── manifest.json
│   └── sw.js                 # Offline-first service worker (focus-os-v1)
├── src/
│   ├── components/
│   │   ├── DepartureBanner.tsx
│   │   ├── ExamsCard.tsx
│   │   ├── GoalsCard.tsx
│   │   ├── Header.tsx
│   │   ├── PomodoroCard.tsx
│   │   ├── SegmentedControl.tsx
│   │   └── TodoCard.tsx
│   ├── lib/
│   │   ├── __tests__/core.test.ts
│   │   ├── audio.ts          # Web Audio bell synthesizer
│   │   ├── burst.ts          # Physics2D particle bursts
│   │   ├── date.ts           # Local-midnight timezone/DST-safe date math
│   │   ├── gsapSetup.ts      # Plugin registration and shared eases
│   │   ├── pomodoro.ts       # Anti-drift timer and 4-session cycle engine
│   │   └── storage.ts        # Defensive localStorage validation & examples
│   ├── store/useFocusStore.ts
│   ├── App.tsx
│   ├── index.css             # Dual-world color/shape tokens & base styles
│   ├── main.tsx
│   └── types.ts
├── DESIGN.md                 # Visual tokens and system rules
└── PRODUCT.md                # Product scope and constraints
```

## Documentation

- [PRODUCT.md](./PRODUCT.md) — product truth, scope, and accessibility requirements
- [DESIGN.md](./DESIGN.md) — design tokens, dual-world layout architecture, and rules
