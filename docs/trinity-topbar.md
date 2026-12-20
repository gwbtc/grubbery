# Grubbery Trinity Top Bar

Grubbery serves a shared, Shadow DOM-isolated navigation bar component so in-ship apps (such as Lattice and Calendar) can mount the exact same Google Suite-inspired upper-right navigation chrome without duplicating CSS or backend wiring.

## Served Artifacts

Grubbery serves both files from the authenticated shell origin (and mirrors them under `/grubbery/tiles/`):

- Script: `/apps/grubbery/trinity-bar.js`
- Stylesheet (optional layout helpers and pre-upgrade sizing): `/apps/grubbery/trinity-bar.css`

## Persistent Upper-Right Controls

1. **3x3 App Drawer**: Nine-dot launcher opening a searchable 3-column grid of installed apps and utilities (Hawk, Terminal, Obelisk, Explorer, Forge, Tools, and third-party desks), with active-app highlighting, direct pin/unpin buttons for the Home Pinned row, a Hidden apps toggle with one-click Unhide, and Home, Inbox, and Install links.
2. **Profile / Account**: Circular avatar button anchored at the far upper right. Shows ship `@p` (click to copy), edit profile, Keys & Permissions (`/apps/grubbery/permits`, MCP keys, AI keys), Settings (`/apps/grubbery#settings`), Billing & Subscriptions (live Armillary balance and quick top-up), Inbox badge, and a persistent Light/Dark theme toggle.

## Mounting in In-Ship Apps

### Option A: Compact Trinity cluster inside an existing app header (Lattice, Calendar, Permits)

Drop `<grubbery-trinity>` into the upper-right corner of your existing header bar:

```html
<link rel="stylesheet" href="/apps/grubbery/trinity-bar.css">
<script src="/apps/grubbery/trinity-bar.js" defer></script>

<header class="app-header">
  <div class="app-header-left">...</div>
  <div class="app-header-center">...</div>
  <grubbery-trinity active-href="/apps/calendar"></grubbery-trinity>
</header>
```

### Option B: Full shared top bar with named slots

Use `<grubbery-topbar>` when the app wants Grubbery to render the entire top chrome:

```html
<link rel="stylesheet" href="/apps/grubbery/trinity-bar.css">
<script src="/apps/grubbery/trinity-bar.js" defer></script>

<grubbery-topbar app="Lattice" active-href="/apps/lattice" sticky></grubbery-topbar>
```

To add center controls (such as search or breadcrumbs), slot an element with `slot="center"`. Omit empty `slot="center"` containers so the bar stays single-row on narrow viewports.

## Sizing, Attributes, Events, and Theme Sync

- Default bar height is `40px` on desktop (`--gtb-height`) and `39px` on mobile (`--gtb-height-mobile`).
- `app`: Label shown next to the home brand icon in full-bar mode.
- `app-icon`: Custom icon URL for the left brand slot.
- `home-href`: Destination for Home links (defaults to `/apps/grubbery`).
- `active-href`: Path prefix highlighted in the 3x3 App Matrix (defaults to `location.pathname`).
- `mode`: `"bar"` (default on `<grubbery-topbar>`) or `"controls"` (default on `<grubbery-trinity>`).
- `sticky`: Sticks the full bar to the top of the viewport.
- `theme`: Optional `"light"` or `"dark"` override. By default, the bar follows `html[data-theme]`, `localStorage['grubbery-theme']`, `/apps/grubbery/launcher.json`, and (in bar mode when none of those are set and `no-host-theme` is not set) `prefers-color-scheme`.
- `no-document-theme`: Boolean. Prevents the component from toggling `data-theme` on the host document's `<html>` element (useful for light-only or custom-themed host pages).
- `no-host-theme`: Boolean. Opts `<grubbery-topbar>` out of automatic host CSS theme adoption (and the `prefers-color-scheme` fallback). By default in bar mode, `<grubbery-topbar>` reads inherited host CSS variables via `getComputedStyle(this)` (`--bg`, `--text`, `--muted`/`--text-muted`, `--border`/`--border-strong`, `--border-soft`, `--accent`/`--green`, `--accent-deep`/`--accent-hover`/`--green-deep`, `--on-accent`, `--err`/`--error`/`--red`, `--font`), falling back to `document.body`/`document.documentElement` computed background, text, and non-default font when variables are unset or unparseable. Adoption runs whenever the host background matches the active light/dark polarity, enforces WCAG AA `4.5:1` contrast across bar, popover, hover, and muted surfaces for text, muted text, accents, primary button labels, and errors (falling back to built-in defaults if a mid-gray host cannot reach `4.5:1`), and re-syncs on `<html>` style/class mutations and `lattheme` events. Explicit `--gtb-*` (or `--gtb-light-*` / `--gtb-dark-*`) custom properties always take priority.
- `allow-manage`: Boolean. Shows a subtle manage (`⋯`) action on tiles inside the 3x3 App Drawer and emits `trinity-tile-manage` when clicked (used by the Home launcher).
- `trinity-theme-change`: Fired on theme toggle with `detail: { theme }`. Host apps can listen to update app-specific styles immediately.
- `trinity-pin-toggle`, `trinity-unhide`, `trinity-tile-manage`, `trinity-ai-open`, `trinity-settings`, `trinity-profile`, `trinity-inbox`, `trinity-install`: Cancelable events fired before fallback navigation, persistence, or modal opening so host apps can wire custom handlers.

## Layout Note

Avoid placing CSS `transform`, `filter`, `backdrop-filter`, or `contain: layout` on ancestors directly wrapping `<grubbery-topbar>` or `<grubbery-trinity>`, so the fixed-position Matrix and Profile popovers anchor accurately to the viewport.
