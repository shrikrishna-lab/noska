# Noska Design System & Styling Guide

This document defines the unified visual language across Noska (web and desktop).

---

## 1. Two-Tone Color Palette (`src/index.css`)

Noska uses a calm, high-contrast two-tone architecture: the outer shell (`--bg`, sidebar, desktop titlebar, tab strip) blends into one warm neutral tone, while all active page content sits inside a distinct rounded content sheet (`--surface`).

### Light Mode (`.light`)
| Token | Value | Usage |
|---|---|---|
| `--bg` / `--sidebar-color` | `#F6F4EE` | Outer shell, sidebar, desktop titlebar, tab bar backdrop |
| `--surface` / `--surface-2` | `#FFFFFF` | Main rounded content sheet, active tab, cards |
| `--surface-1` | `#EFECE4` | Secondary buttons, search inputs, subtle inset containers |
| `--surface-3` | `#E7E3D9` | Hover/pressed neutral surfaces |
| `--surface-4` | `#DCD7CA` | Strong neutral fills |
| `--sheet-frame` | `#E8E4DA` | `4px` cushioned frame border on the main content sheet & active tab |
| `--border` | `rgba(26, 26, 24, 0.08)` | Hairline dividers and secondary borders |
| `--text` | `#1A1A18` | Primary ink & primary button fill |
| `--text-secondary` | `#5C5A54` | Secondary labels & icons |
| `--text-muted` | `#8A8780` | Captions, placeholders, timestamps |
| `--accent-lavender` | `#EFE7FF` | AI pill & tier badge fill |
| `--accent-lavender-ink` | `#6E46C9` | AI pill & tier badge ink |

### Dark Mode (`:root`)
| Token | Value | Usage |
|---|---|---|
| `--bg` / `--sidebar-color` | `#111110` | Deep charcoal outer shell, sidebar, desktop titlebar |
| `--surface` / `--surface-2` | `#1D1D1B` | Lighter charcoal rounded content sheet & active tab |
| `--surface-1` | `#262623` | Secondary buttons, search inputs, subtle inset containers |
| `--surface-3` | `#2F2F2B` | Hover/pressed neutral surfaces |
| `--sheet-frame` | `#2A2A26` | `4px` frame border on the main content sheet & active tab |
| `--border` | `rgba(255, 255, 255, 0.08)` | Hairline dividers |
| `--text` | `#F5F4F0` | Primary ink & primary button fill |
| `--text-secondary` | `#9A9891` | Secondary labels & icons |
| `--accent-lavender` | `#5B2E91` | AI pill & tier badge fill |
| `--accent-lavender-ink` | `#FFFFFF` | AI pill & tier badge ink |

---

## 2. Shell, Sheet & Tab Geometry

- **Desktop Titlebar (`src/components/desktop/DesktopTitleBar.tsx`)**:
  - Height `36px` (`h-9`), `bg-[var(--bg)]`, no bottom border.
  - Left: Noska logo (`/logo-256.webp`), `Noska` label, and `PanelLeft` sidebar toggle.
  - Right: Window controls only (`Minimize`, `Maximize/Restore`, `Close`).
- **Sidebar (`src/components/Sidebar.tsx`)**:
  - Renders directly on `bg-[var(--bg)]` with no border-right divider, card, or shadow.
  - Scrollbar hidden via `no-scrollbar` with a top fade mask matching `var(--bg)`.
- **Main Content Sheet (`src/App.tsx`)**:
  - `rounded-[26px] border-4 border-[var(--sheet-frame)] bg-[var(--surface)] shadow-none`
  - Every inner view (`PaneContainer`, `Topbar`, `AIHomeView`, `MeetingsHub`, `Calendar`) renders on `bg-[var(--surface)]` so the sheet stays pure white (light) or lighter charcoal (dark).
- **Connected Browser Tabs (`src/components/tabs/WorkspaceTabBar.tsx`)**:
  - Overlaps the `4px` sheet top border (`-mb-[4px]`).
  - Active tab uses `rounded-t-[16px] border-t-4 border-x-4 border-[var(--sheet-frame)] bg-[var(--surface)]` with `16×16` `strokeWidth="4"` concave outward fillets and a `4px` bottom bridge so the horizontal border disappears under the selected tab.
  - Spring-gliding `layoutId="workspace-active-tab-shell"` (`stiffness: 420, damping: 32, mass: 0.75`) animates tab switching.
  - Inactive tab hover uses a subtle `rounded-t-[13px] rounded-b-[4px]` lift silhouette.

---

## 3. Typography

- **Display / Page Headings (`font-serif`)**: `Newsreader`, Georgia, serif — used for page titles (`Calendar`, `Meetings`, `Welcome to Noska AI`, `Create New Page`), month titles (`December 2026`), and large editorial stat counts.
- **UI & Body (`font-sans`)**: Clean sans-serif for controls, navigation, labels, and body copy.
- **Hierarchy**: One serif headline, clear primary action, then content. Avoid permanent subtitle clutter under page titles.

---

## 4. Buttons, Inputs & Tabs (No Circular Pills)

Noska uses **soft rounded rectangles (`rounded-[10px]` / `rounded-[12px]`)** rather than circular `rounded-full` pills for buttons, search inputs, badges, and steppers:

- **Primary CTA**: `rounded-[10px] bg-[var(--text)] text-[var(--surface)] h-8 px-3.5 text-[12px] font-medium` (one clear primary action per view).
- **Secondary Buttons & Inputs**: `rounded-[10px] border border-[var(--border)] bg-[var(--surface-1)] text-[var(--text)] h-8 px-3 text-[12px] font-medium hover:bg-[var(--hover)]`.
- **AI Action**: `rounded-[10px] bg-[var(--accent-lavender)] text-[var(--accent-lavender-ink)]` with `NoskaAITwinkleIcon`.
- **View Tabs**: Plain text tabs with a `2px` `bg-[var(--text)]` bottom underline on the active tab (no boxed tab bars).
- **Summary Stat Bars**: Single unified container (`rounded-[16px] border border-[var(--border)] bg-[var(--surface-1)]/45 divide-x divide-[var(--border)]`) instead of disconnected mini-cards.

---

## 5. Custom Action Icons (`src/components/ui/customActionIcons.tsx`)

- `CanvasEaselIcon`: Easel with paintbrush & swirl (Topbar mode switcher)
- `ShareSendIcon`: Solid send arrow (Topbar Share)
- `FavoriteCardHeartIcon`: List document with heart — stays neutral `currentColor` and smoothly transitions only the heart to soft pink (`#E86A92`) when favorited
- `ReadingBookIcon`: Solid open book (Topbar Reading Mode)
- `InviteEnvelopeIcon`: Clean pentagon envelope (Sidebar Inbox / Invites)
- `CollabGroupIcon`: Three-person group (Collab bar & Collaboration Hub)
- `NoskaAITwinkleIcon`: Calligraphic N-wave stroke with twinkling star accent (AI surfaces)
- All Topbar icons animate smoothly on hover.
