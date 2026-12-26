# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Solo student or deep-worker managing daily focus sessions, prioritized tasks, exam deadlines, and milestone-based goals inside one single-screen desktop utility.

## Product Purpose
Focus OS is a local-first, 1-click installable desktop PWA that keeps focus timing, prioritized tasks, exam countdowns, and future goals on one distraction-free screen with instant synchronous persistence (`focus_os_state_v1`). Success means opening one window, starting a focused session linked to a top-priority task, tracking exam urgency accurately, and stepping goals across clear milestones with zero setup or cloud lock-in.

## Positioning
Zero-backend, zero-auth, zero-external-network productivity cockpit that links an anti-drift Pomodoro timer directly to a pinned priority task alongside timezone/DST-safe exam countdowns and discrete `0% / 25% / 50% / 100%` goal milestones.

## Operating Context
Desktop-first (`1440x900` viewport fit, responsive down to `375px`), installed via Chrome "Install App" or Safari "Add to Dock", used daily in both bright daytime study spaces and late-night sessions (supporting both Dark and Light themes).

## Capabilities and Constraints
- All 4 core modules stay 1-click accessible (layout topology, navigation shell, and visual world are open to redesign):
  1. **Pomodoro Timer:** Anti-drift timestamp engine (`Focus` / `Short Break` / `Long Break`, 4-session Long Break cycle, Web Audio bell chime, `Space` toggle, `1-120` min settings, local-midnight daily counter, pinned-task Focus Link with `Mark Done`).
  2. **To-Do List:** Grouped under `High Priority`, `Medium Priority`, and `Low Priority` categories; quick capture with labeled priority selector; inline double-click edit; one-click priority recategorization; pin-to-timer; `Active` / `Completed` / `All` filters; `Clear Completed`.
  3. **Examination Dates Tracker:** Local-midnight timezone/DST-safe countdowns, chronological auto-sort, urgency states (`Today` / `1-3d`, `4-7d`, `>7d`, `Passed`), inline add/edit, archive/delete.
  4. **Future Goals Tracker:** `Working On`, `Up Next`, and `Completed` status buckets, discrete `0%`, `25%`, `50%`, `100%` milestone controls, optional description and target date, one-click status moves.
- **Stack & persistence:** Vite + React + strict TypeScript + Tailwind CSS + `lucide-react` + `gsap`/`@gsap/react` kinetic animations + bundled offline fonts + defensive `localStorage` (`focus_os_state_v1`) + offline service worker.
- **Hard product exclusions:** No fake analytics charts, weather widgets, motivational quotes, social links, emojis as UI icons, or unremovable dummy data (clean empty state with opt-in `Load example data`).

## Brand Commitments
- Display name: **Focus OS**.
- Single-click local-first utility without account friction or external network calls.
- Keep GSAP-powered motion responsive and respectful of `prefers-reduced-motion`.

## Evidence on Hand
- Existing working application at `/Users/pavansiva/Desktop/focus-os/` with synthetic opt-in example data: 4 active tasks (2 High, 1 Medium, 1 Low) + 1 completed, 5 exams (`1d left`, `3d left`, `5d left`, `14d left`, `Passed`), and 4 goals (2 Working On at `50%` and `25%`, 1 Up Next, 1 Completed).
- No real user testimonials, benchmarks, or external media assets.

## Product Principles
1. One screen, zero clutter: all four workflows stay immediately visible or one click away without buried menus.
2. Time honesty: countdowns and focus timers never drift across tabs, reloads, timezones, or DST transitions.
3. Priority first: urgent tasks and imminent exams surface immediately above lower-urgency work.
4. Discrete clarity: clear milestones (`0% / 25% / 50% / 100%`) beat fiddly micro-adjustments.
5. Local ownership: every edit persists synchronously in-browser with full corruption recovery.

## Accessibility & Inclusion
- WCAG AA contrast (at least 4.5:1 for body and readable muted text, 3:1 for large text).
- Native interactive controls (`<button>`, `<label>`, `<input>`), visible `:focus-visible` rings, keyboard support (`Space` timer toggle, `Enter`/`Escape` inline forms).
- Respect `prefers-reduced-motion: reduce`; keep pinch zoom enabled (`width=device-width, initial-scale=1.0`).
