---
name: Focus OS
description: Dual-world local-first personal productivity utility switching between Departure Board and Klein Grid.
colors:
  departure-canvas: "#0F1115"
  departure-surface: "#171A21"
  departure-elevated: "#202530"
  departure-border: "#262B36"
  departure-border-hover: "#3B4354"
  departure-ink: "#F4F5F7"
  departure-muted: "#8E97A8"
  signal-yellow: "#FACC15"
  signal-yellow-ink: "#0B0D10"
  klein-canvas: "#F9FAFC"
  klein-surface: "#FFFFFF"
  klein-grid-line: "#E3EAF6"
  klein-border: "#CBD5E1"
  klein-ink: "#0A0B0E"
  klein-muted: "#586478"
  klein-blue: "#1D4ED8"
  klein-blue-deep: "#1E40AF"
  urgency-rose: "#DC2626"
  urgency-rose-dark: "#F87171"
  urgency-amber: "#B45309"
  urgency-amber-dark: "#FBBF24"
  status-emerald: "#047857"
  status-emerald-dark: "#34D399"
typography:
  heading:
    fontFamily: "Inter Variable, -apple-system, BlinkMacSystemFont, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "-0.015em"
  banner-headline:
    fontFamily: "Inter Variable, -apple-system, BlinkMacSystemFont, sans-serif"
    fontSize: "1.375rem"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "-0.025em"
  body:
    fontFamily: "Inter Variable, -apple-system, BlinkMacSystemFont, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: 1.4
  timer-departure:
    fontFamily: "JetBrains Mono Variable, ui-monospace, SFMono-Regular, monospace"
    fontSize: "2rem"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "-0.03em"
  timer-klein:
    fontFamily: "JetBrains Mono Variable, ui-monospace, SFMono-Regular, monospace"
    fontSize: "2.75rem"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "-0.03em"
  label-mono:
    fontFamily: "JetBrains Mono Variable, ui-monospace, SFMono-Regular, monospace"
    fontSize: "0.6875rem"
    fontWeight: 500
    lineHeight: 1.2
rounded:
  departure-card: "10px"
  departure-control: "7px"
  klein-card: "4px"
  klein-control: "4px"
  pill: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "20px"
components:
  departure-band:
    backgroundColor: "{colors.signal-yellow}"
    textColor: "{colors.signal-yellow-ink}"
    padding: "10px 20px"
  departure-band-pill:
    backgroundColor: "{colors.signal-yellow-ink}"
    textColor: "{colors.departure-ink}"
    rounded: "{rounded.pill}"
    padding: "0 12px"
    height: "28px"
  button-departure-primary:
    backgroundColor: "{colors.signal-yellow}"
    textColor: "{colors.signal-yellow-ink}"
    rounded: "{rounded.departure-control}"
    height: "32px"
    padding: "0 14px"
  button-klein-rail-primary:
    backgroundColor: "{colors.klein-surface}"
    textColor: "{colors.klein-blue}"
    rounded: "{rounded.klein-control}"
    height: "40px"
    padding: "0 20px"
  milestone-active-departure:
    backgroundColor: "{colors.signal-yellow}"
    textColor: "{colors.signal-yellow-ink}"
    rounded: "{rounded.departure-control}"
    height: "28px"
  milestone-active-klein:
    backgroundColor: "{colors.klein-blue}"
    textColor: "{colors.klein-surface}"
    rounded: "{rounded.klein-control}"
    height: "28px"
---

# Design System: Focus OS

## Overview
**Creative North Star: "Two Precision Instruments, One State"**

Focus OS deliberately replaces generic dark-indigo SaaS dashboards with two switchable, fully committed architectural worlds that share the exact same live Pomodoro timer, priority-categorized tasks, timezone-safe exam countdowns, and discrete goal milestones. Users flip between them in one click from the header switcher without losing a second of state.

- **Departure Board (`departure`, default dark):** Inspired by international airport wayfinding clarity (`wayfinding-cartography-signage-terminal-yellow-wayfinding`). A matte charcoal workbench topped by a saturated yellow (`#FACC15`) horizontal deadline band keeps the next imminent exam impossible to miss.
- **Klein Grid (`klein`, default light):** Inspired by Dutch modernist drafting grids (`crouwel-grid-specimen`). A cool paper canvas with crisp `24px` drafting gridlines and sharp `4px` corners sits beside a full-height committed International Klein Blue (`#1D4ED8`) right-hand Focus Rail.

Both worlds honor strict flatness, crisp `1px` borders, zero glassmorphism, zero drop-shadow soup, and zero emojis as UI icons.

**Key Characteristics:**
- 1-click workspace switcher (`Departure` ↔ `Klein Grid`) persisted in `focus_os_state_v1`, with independent Light/Dark inversion for both worlds.
- Semantic colors (red, amber, emerald) reserved strictly for exam urgency and task priority categories.
- Tabular monospace numerals (`JetBrains Mono Variable`) on every timer, date, count, countdown badge, and milestone.
- Tactile GSAP choreography (`Flip` sliding pills and cross-category task moves, `DrawSVG` header emblem, `ScrambleText` deadline/mode changes, `Physics2DPlugin` completion bursts) gated by `prefers-reduced-motion`.

## Colors
Each world commits one unmistakable structural color field rather than scattering decorative accents across neutral cards.

### Primary
- **Signal Yellow (`#FACC15`)**: Departure Board full-width deadline band, active Start trigger, active timer ring, pinned task border, and active goal milestone fill. Always paired with near-black ink (`#0B0D10`).
- **International Klein Blue (`#1D4ED8`)**: Klein Grid full-height right Focus Rail, primary actions, active goal milestone fills, and pinned-task square indicator. Always paired with pure white ink (`#FFFFFF`).

### Neutral
- **Departure Charcoal (`#0F1115` canvas, `#171A21` surface, `#202530` elevated, `#262B36` borders)**: Calm high-contrast nocturnal workbench.
- **Klein Drafting Paper (`#F9FAFC` canvas, `#FFFFFF` surface, `#E3EAF6` 24px grid lines, `#CBD5E1` borders)**: Crisp architectural daylight sheet.
- **Readable Muted Ink (`#8E97A8` dark / `#586478` light)**: Tuned above WCAG AA (≥4.5:1) on their respective card surfaces.

### Semantic
- **Urgency Rose (`#F87171` dark / `#DC2626` light)**: High Priority tasks and imminent exams (`Today` / `1–3d left`).
- **Caution Amber (`#FBBF24` dark / `#B45309` light)**: Medium Priority tasks and approaching exams (`4–7d left`).
- **Completion Emerald (`#34D399` dark / `#047857` light)**: Low Priority tasks, Break timer rings, completed checkboxes, and `100%` goal milestones.

### Named Rules
**The Structural Color Rule.** In Departure Board, saturated yellow owns the urgency band and primary action only. In Klein Grid, saturated blue owns the right-hand Focus Rail and primary actions only. Semantic hues never decorate static chrome.

**The Inverted Polarity Rule.** Switching to `Departure` lands in dark mode (`#0F1115`); switching to `Klein Grid` lands in light mode (`#F9FAFC`). Both remain freely invertible via the header Sun/Moon toggle.

## Typography
- **UI Sans (`Inter Variable`):** Clean humanist proportions with tight negative tracking (`-0.015em` headings, `-0.025em` deadline headline).
- **Tabular Mono (`JetBrains Mono Variable`):** Enforced with `font-variant-numeric: tabular-nums` on every countdown, clock, date stamp, counter, and milestone percentage so digits never jitter.

### Hierarchy
- **Klein Timer** (`44px`, `600`, `line-height: 1`, `-0.03em` tracking): Monumental center readout inside the blue right rail.
- **Departure Timer** (`32px`, `600`, `line-height: 1`, `-0.03em` tracking): Crisp compact readout in Column 1.
- **Deadline Headline** (`18–22px`, `700`, `-0.025em` tracking): Immediate next exam inside the yellow band.
- **Section Headings** (`13–14px`, `600`): Card titles (`Tasks`, `Exams`, `Goals`).
- **Task / Goal Titles** (`13px`, `500–600`): Clear scannable item names.
- **Metadata & Badges** (`11–12px`, `500` mono): Dates, counts, countdowns, and `0% / 25% / 50% / 100%` buttons.

## Layout
- **Desktop Viewport Lock (`>= 1024px`):** Fits `1440×900` cleanly (`h-dvh overflow-hidden`) with internal scrolling inside module lists.
- **Departure Board Topology:** Full-width `48px` Header → Full-width yellow `DepartureBanner` → 12-column workbench (`3 cols`: Timer + Exams | `5 cols`: Tasks | `4 cols`: Goals).
- **Klein Grid Topology:** Left `minmax(0, 1fr)` gridded sheet (`48px` Header + stacked upper `Tasks` + lower 2-column `Exams` & `Goals`) | Right `340px–372px` full-height Klein Blue Focus Rail.
- **Mobile (`< 1024px`):** Stacks vertically with natural scrolling and zero horizontal overflow down to `375px`.

## Elevation & Depth
Strictly flat architectural surfaces separated by crisp `1px` borders and surface-value steps. No ambient drop shadows on cards, no backdrop blur glassmorphism, and no neon halos. Only floating popovers (Pomodoro settings) carry a single crisp elevation shadow (`0 12px 28px -8px rgba(0, 0, 0, 0.35)`).

## Shapes
- **Departure Board:** Gently machined `10px` card radius, `7px` controls, full-pill (`9999px`) queue chips inside the yellow band.
- **Klein Grid:** Sharp modernist `4px` card and control radius throughout, square `2px` cycle pips and pinned indicator inside the right rail.

## Components
- **Segmented Control (`SegmentedControl.tsx`):** Houses the workspace switcher, timer mode tabs, task filters, and goal status tabs using a GSAP `Flip` sliding active pill.
- **Departure Deadline Band (`DepartureBanner.tsx`):** Full-width `#FACC15` bar showing the next unarchived exam (`ScrambleText` transition), up to 3 queued black pills, and a direct `+ Add exam` trigger.
- **Dual-World Pomodoro (`PomodoroCard.tsx`):** Renders either as a compact dark card (`departure`) or a full-height `#1D4ED8` right rail (`klein`) sharing one anti-drift `targetEndTime` engine.
- **Categorized Tasks (`TodoCard.tsx`):** Groups tasks under `High Priority`, `Medium Priority`, and `Low Priority` headers (empty buckets hidden), with labeled quick-capture chips, double-click inline edit, pin-to-timer, and GSAP `Flip` cross-category moves.
- **Discrete Milestone Goals (`GoalsCard.tsx`):** Progress bar + four discrete milestone buttons (`0%`, `25%`, `50%`, `100%`) with emerald completion state and particle burst.
- **Timezone-Safe Exams (`ExamsCard.tsx`):** Chronological auto-sort with local-midnight countdown badges (`Today`/`1–3d`, `4–7d`, `>7d`, `Passed`), inline add/edit, and archive toggle.

## Do's and Don'ts
### Do:
- **Do** keep `font-mono-tabular` on every number, clock, date, and percentage.
- **Do** use native `<button>`, `<input>`, `<label>` controls with visible `:focus-visible` outlines.
- **Do** keep semantic rose, amber, and emerald exclusively for urgency and priority states.
- **Do** respect `prefers-reduced-motion: reduce` across CSS and GSAP `matchMedia()`.

### Don't:
- **Don't** add neon glows, glassmorphism blurs, gradients, or decorative card shadows.
- **Don't** replace `lucide-react` icons with emojis.
- **Don't** use `transition-all` or hide `:focus-visible` outlines.
- **Don't** add unrequested widgets (analytics charts, weather, quotes, social links).
