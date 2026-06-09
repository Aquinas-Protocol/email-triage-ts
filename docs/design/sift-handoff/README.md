# Handoff: SIFT — Spam Identification & Filtering Tool

## Overview
SIFT is a standalone email-triage dashboard. Its **primary job** is collecting spam-flagged emails into a review queue and letting the user **approve them for deletion** in a safe, two-step flow. Secondary functions: sorting the queue, an allowlist of trusted senders, a "cleared" history, four configuration surfaces (integration, cull flag, cron schedule, SSE ledger), and a **live streaming event ledger**.

The design is a single-screen app: a fixed left sidebar + a scrolling main column, with overlays (a right-side streaming drawer, modals, and a toast) layered on top.

## About the Design Files
The files in this bundle are **design references created in HTML/React-via-Babel** — prototypes that demonstrate the intended look, copy, and behavior. They are **not** production code to ship as-is (they transpile JSX in the browser with `@babel/standalone`, use global `window.*` exports to share components, and load React from a CDN).

**The task is to recreate these designs in the target codebase's existing environment**, using its established framework, component library, routing, and state patterns. If no front-end environment exists yet, choose an appropriate one (React + a CSS solution is the natural fit given the structure here). Treat the HTML as the source of truth for **layout, spacing, color, typography, copy, and interaction**.

## Fidelity
**High-fidelity (hifi).** Final colors, typography, spacing, radii, and interactions are all specified. Recreate the UI pixel-faithfully using the codebase's own primitives. Exact hex values, font sizes, and pixel measurements are listed in the **Design Tokens** section and inline below.

---

## Layout (app shell)
- Root: `display:flex; height:100vh; overflow:hidden; background:var(--canvas)`.
- **Sidebar**: fixed `width:256px`, `border-right:1px solid --line`, `background:--surface`, vertical flex. Does not scroll.
- **Main**: `flex:1; overflow-y:auto`. Contains the active view.
- **Ledger drawer**: `position:fixed; top/right/bottom:0; width:392px (max 92vw); z-index:50`. Slides in via `transform:translateX(0 ↔ 100%)`, `transition:.26s cubic-bezier(.3,.9,.3,1)`.
- **Modals**: centered overlay, `z-index:60`, scrim `rgba(28,24,20,.34)` + `backdrop-filter:blur(2px)`.
- **Toast**: fixed bottom-center, `z-index:80`.

---

## Screens / Views

### 1. Spam Review (primary, default view)
**Purpose:** Review spam-flagged messages and approve deletions.

**Header** (`padding:22px 28px 0`)
- H1 "Spam Review" — 23px / 700 / letter-spacing -.02em / `--ink`.
- Sub: "`{N}` messages flagged for deletion · awaiting your approval" — 13.5px / `--ink-soft`, the count bolded in `--ink`.
- Right: a "sort" label (mono 11.5px, `--ink-faint`) + a **segmented control** toggling `Confidence` / `Sender`. Segmented control: `--chip` track, 1px `--line` border, radius 9, 3px padding; active segment is `--surface` with a soft shadow, 12.5px / 600.

**Bulk action bar** (`padding:16px 28px 0`)
- A rounded card (radius 13, 1px `--line`, `--surface`; turns `--accent-wash` when ≥1 row selected).
- Left: a select-all **checkbox** (supports indeterminate), then a status line: "`{n}` selected · `{KB}` KB to reclaim" (mono for the KB) or, when empty, "Select messages to approve for deletion" in `--ink-soft`.
- Right cluster (gap 9): `Clear` (ghost, disabled when none), `Keep` (default/outline + check icon), **`Approve deletion (n)`** (danger, trash icon). Buttons dim to ~0.5 opacity when nothing is selected.

**Message list** (`padding:16px 28px 40px`)
- Container: radius 14, 1px `--line`, `--surface`, subtle shadow `0 1px 2px rgba(33,29,24,.03)`.
- Each **row** is a CSS grid: `26px [avatar auto] minmax(0,1.5fr) minmax(0,2fr) auto auto`, `align-items:center; gap:14px`, `padding:13px 16px` (comfortable) or `9px 16px` (compact), `border-bottom:1px solid --line-faint`.
  - **Checkbox** (26px col).
  - **Avatar** (optional, toggle): rounded-square initials, 36px (30px compact). Background/foreground derived from a hash of the sender name into an oklch hue — `bg: oklch(0.93 0.035 H)`, `text: oklch(0.42 0.09 H)`, `border: oklch(0.88 0.04 H)`.
  - **Sender**: name 13px / 600 / `--ink` (truncates); email mono 11px / `--ink-faint` (truncates).
  - **Subject + reasons**: subject 13px / `--ink` (truncates); below it a flex row (gap 6) of **reason chips**. First chip is "hot" tone, rest neutral. (Reason chips hidden in compact density.)
  - **Confidence** (justify start): see Confidence component below.
  - **Meta / actions** (justify end, min-width 92): by default shows time (12px `--ink-soft`) over size (mono 10.5px `--ink-faint`), right-aligned, `white-space:nowrap`. **On row hover**, this is replaced by two 30px icon buttons: Keep (safe-outline, check) and Delete-now (danger-outline, trash).
- **Row interaction:** clicking anywhere on the row toggles its selection. Selected rows get `--accent-wash` background; hover (unselected) gets `--canvas`.
- **Empty state:** when the queue is cleared, a dashed-border card (radius 14) with a safe-green check medallion, "Queue clear" (16px/700) + "No messages awaiting approval. The next scheduled sweep will refill this list."

### 2. Allowlist
Static list (max-width 760) of trusted senders that the cull flag never touches. Header "Allowlist" + sub. Rows: avatar + name (13px/600) + email (mono 11px) + an "Always deliver" neutral chip. Seed entries: Stripe, GitHub, Vercel, Linear, "Mom".

### 3. Cleared
Session history (max-width 820) of approved-for-deletion messages. Each row: a 28px danger-wash trash medallion + subject + sender email + a confidence **badge**. Empty state: dashed card "No cleared messages yet."

---

## Overlays

### Confirm-deletion modal (step 2 of the core flow)
Opens from `Approve deletion (n)`. Title "Permanently delete `{n}` message(s)?", sub "This empties them from the mailbox. Allowlisted senders are never touched.", trash icon in an accent-wash medallion.
- Three stat tiles (flex, gap 10): **Messages** (count), **Top score** (max %), **Senders** (distinct domain count). Tile: `--canvas` bg, 1px `--line`, radius 11; value mono 20px / 700.
- Scroll list (max-height 200, radius 11, 1px `--line`) of the selected messages: a score-colored dot + subject (truncates) + sender domain (mono 11px).
- Footer: `Keep reviewing` (ghost) + **`Delete {n} permanently`** (danger, trash).
- On confirm: rows removed from queue, each logged to the ledger as a `cull` event, deleted items pushed into Cleared, and an undo toast shown.

### SSE Ledger drawer (`Email-triage SSE ledger` button)
A right drawer simulating a Server-Sent-Events stream.
- Header: 36px dark medallion (activity icon) + "SSE Ledger" title + a **LIVE/PAUSED pill** (mono 10px; animated ping dot when live, safe-green; gray when paused). Sub line: mono `GET /events · streaming|paused · {n} rx`. Pause/Play and Close icon buttons (32px, 1px `--line`).
- Body: newest-first event rows (`border-bottom:1px solid --line-faint`, `padding:9px 18px`): a mono `HH:MM:SS` clock (52px), a colored status dot, an event-kind label (mono 10px / 700 / tracking .06em), and the message (12.5px / `--ink`). Newest row animates in (`ledgerIn .3s`).
- Event kinds & dot colors: `SCAN` `--ink-faint`, `FLAG` `--danger`, `RULE` `--accent`, `ALLOW` `--safe`, `CULL` `--danger`.
- Footer: mono micro-text `event-stream · keep-alive` / `retry: 3000ms`.
- **Stream behavior:** a new event is emitted on a random 2.2–5.4s interval (skipped while paused). A small pub/sub bus also lets the app push real events (deletions, keeps, undos) into the same stream. Cap history at 80 rows.
- In production, replace the simulated timer with a real `EventSource('/events')`; map each event `kind` to the dot color and label above.

### Four setup modals
All share the modal shell: centered card, max-width ~520–540, radius 16, header with an accent-wash icon medallion + title + sub + close, scrollable body, footer with right-aligned actions. Saving any of them fires a success toast and closes.
1. **Setup Email Integration** (plug icon): selectable provider cards (Gmail — pre-connected, Outlook, Generic IMAP) showing OAuth scope notes; an "Active account" field; "Sync window" + "Action scope" selects (Label only / Move to trash / Permanent delete).
2. **Setup Email Cull Flag** (flag icon): a **confidence threshold slider** (50 lenient → 99 strict, accent-colored) that decides what enters the review queue; plus toggleable signal cards (high-risk TLDs, credential phishing, mismatched reply-to, suspicious attachments, unsubscribed bulk).
3. **Set Personal Scheduled cron jobs** (clock icon): radio list of cron presets (`*/15 * * * *`, `0 * * * *`, `0 7,19 * * *`, `0 8 * * 1`) each showing the expression in accent mono + a tag; a custom-expression mono input; a "pause while reviewing manually" checkbox. Local timezone noted.
4. **Email-triage SSE ledger**: not a modal — its button **toggles the drawer** above.

### Toast
Fixed bottom-center pill: dark `--ink` bg, `--canvas` text, radius 12, slide-up entrance. Safe-green check medallion + message; optional **Undo** button (translucent). Auto-dismisses after ~5.2s. Undo restores removed messages to the top of the queue and logs an `allow`/undo event.

---

## Interactions & Behavior
- **Core deletion flow:** select (row click / checkbox / select-all with per-row override) → `Approve deletion (n)` → confirm modal → remove + ledger log + Cleared + undo toast.
- **Per-row quick actions** appear on hover (Keep / Delete now), each with its own toast + undo.
- **Sort** re-orders the queue by confidence (desc) or sender name (asc) — purely a view transform, selection is preserved.
- **Navigation** swaps the main view between Spam Review / Allowlist / Cleared (no page reload; sidebar counts update live).
- **Ledger** streams continuously while open and not paused; deletions/keeps/undos are injected into it in real time.
- **Animations:** `fade .16s` (overlay), `pop .18s cubic-bezier(.2,.9,.3,1.2)` (modal), `slideup .22s` (toast), `ledgerIn .3s` (new ledger row), `ping 1.6s infinite` (live dot). Honor `prefers-reduced-motion` in production.
- **Responsive:** desktop-first. The 256px rail and 392px drawer should collapse/overlay on narrow viewports (drawer already caps at 92vw).

## State Management
- `view`: `'spam' | 'allow' | 'cleared'`.
- `emails`: array of message objects (see shape below); `selected` is per-item.
- `cleared`: messages approved for deletion this session.
- `sort`: `'confidence' | 'sender'`.
- `modal`: `null | 'integration' | 'cull' | 'cron'`.
- `ledgerOpen`, `paused`: drawer + stream state.
- `toast`: `{ msg, undo?, restore?: Email[] }` with an auto-dismiss timer; undo re-inserts `restore`.
- Tweaks (persisted, optional in prod): `accent`, `density`, `confidenceStyle`, `showAvatars`.

**Email object shape:**
```
{ id, sender:{name,email,domain}, subject, reasons:[string,...],
  time:"2m ago", size:"44 KB", score:0-100, selected:bool }
```
In production these come from the mail provider + spam classifier; `score` is the model's spam-confidence, `reasons` are the matched signals.

---

## Components to build
- **Button** — variants: `primary` (accent), `danger`, `safe`, `default` (outline), `ghost`, `quiet`; sizes sm/md/lg; optional leading icon; radius 9, weight 600.
- **Checkbox** — custom; supports `checked` and `indeterminate`; accent fill; 18px default.
- **Avatar** — initials, hashed oklch color, rounded square.
- **Chip** — `neutral` and `hot` tones; 11.5px / 600 / radius 6.
- **Confidence** — three display styles (set via tweak):
  - `bar`: a % label (color-coded) above a 5px track filled to `score%`.
  - `badge`: a colored mono `{score}%` pill.
  - `dots`: five dots filled proportionally + the numeric score.
  - **Score → color:** lerp `t=(score-50)/50` (clamped) across oklch hue `145 → 25` (green→red) at `oklch(0.62 0.16 H)`.
- **Modal / Overlay**, **Toast**, **Field** (label + hint wrapper), **Segmented control**, **Ledger row**, **Sidebar nav item**.

## Icons
All UI icons are inline stroke SVGs (24×24, `currentColor`, 1.75 stroke, round caps/joins) defined in `icons.jsx` — shield, mail, inbox, check, trash, plug, flag, clock, activity, sort, chevron, close, search, bolt, dot, pause, play, undo, settings, archive. Swap for the codebase's existing icon set (Lucide/Feather equivalents map 1:1). No raster assets are used. Avatars and any message "images" are placeholders — none required.

## Design Tokens
```
/* Neutrals (warm) */
--canvas:      #f7f5f1   /* app background */
--surface:     #ffffff   /* cards, sidebar, rows */
--ink:         #211d18   /* primary text */
--ink-soft:    #6c6357   /* secondary text */
--ink-faint:   #9d9488   /* tertiary / mono meta */
--line:        #ece8e0   /* borders */
--line-faint:  #f3f0ea   /* row dividers */
--line-strong: #dcd6cb   /* input borders, unchecked box */
--chip:        #f3f1eb   /* chip / segmented track */
--track:       #ebe8e1   /* confidence bar track */

/* Accent (tweakable; coral is default) */
--accent:      #dd5a3f                                   /* options: #3f63dd #1f9268 #7a52d8 #1b1916 */
--accent-ink:  #ffffff
--accent-wash: color-mix(in oklab, var(--accent) 9%,  #fff)
--accent-line: color-mix(in oklab, var(--accent) 26%, #fff)

/* Semantic */
--safe:        #1f9268
--safe-wash:   color-mix(in oklab,#1f9268 10%,#fff)
--danger:      #d23f2c
--danger-ink:  #fff
--danger-text: color-mix(in oklab,#d23f2c 78%,#2a0d07)   /* hot chip / readable danger text */
--danger-wash: color-mix(in oklab,#d23f2c 8%, #fff)
--danger-line: color-mix(in oklab,#d23f2c 24%,#fff)

/* Type */
font (UI):   'Plus Jakarta Sans', system-ui, sans-serif   /* weights 400–800 */
font (mono): 'JetBrains Mono', ui-monospace, monospace     /* scores, emails, ledger, cron */

/* Radius */ chips 6 · inputs/buttons 9 · cards 11 · containers 13–14 · modal 16
/* Shadow */ card 0 1px 2px rgba(33,29,24,.03) · modal 0 24px 60px -16px rgba(28,24,20,.34)
            · drawer -20px 0 50px -24px rgba(28,24,20,.3) · toast 0 16px 40px -10px rgba(28,24,20,.45)
```
Type scale (px): H1 23 · section/value 16–20 · body 13–13.5 · labels 12–12.5 · meta/mono 10.5–11.5 · micro 10.

## Screenshots
Reference captures live in `screens/` (1280×860 viewport, coral default accent):
- `01-spam-review-queue.png` — the primary view: sidebar, sort control, bulk action bar, message rows with confidence bars + reason chips.
- `02-confirm-deletion-modal.png` — step 2 of the core flow: the "Permanently delete N messages?" confirmation with stat tiles + the affected-message list.
- `03-sse-ledger-drawer.png` — the live streaming SSE ledger drawer (LIVE pill, timestamped colour-coded events).
- `04-setup-integration-modal.png` — representative setup modal (provider picker + fields). The Cull Flag and Cron modals reuse this exact shell — see their per-modal specs above.

> Dev affordance: the prototype accepts a `?auto=` query param to deep-link a state for screenshotting/QA — `ledger`, `integration`, `cull`, `cron`, `confirm`, or `cleared`.

## Files in this bundle
- `Email Triage.html` — shell: fonts, global CSS/keyframes, script load order, mount.
- `app.jsx` — theme variables, Sidebar, Spam Review view, Row, Confirm modal, segmented control.
- `root.jsx` — Allowlist + Cleared views and the root `App` (state, modals, toast, undo, tweaks wiring).
- `components.jsx` — Button, Checkbox, Avatar, Chip, Confidence, Modal/Overlay, Toast, Field.
- `ledger.jsx` — SSE Ledger drawer + the `LedgerBus` pub/sub + simulated stream.
- `setups.jsx` — the three configuration modals.
- `icons.jsx` — inline SVG icon set.
- `data.jsx` — sample senders, subjects, reasons, scores, seed + stream events (replace with live data).
- `tweaks-panel.jsx` — the in-design tweak panel (prototype-only; not needed in production).

## How to preview the reference
Open `Email Triage.html` in a browser (it loads React + Babel from CDNs and transpiles the `.jsx` files at runtime). This is for reference only — do not ship this transpile-in-browser setup.
