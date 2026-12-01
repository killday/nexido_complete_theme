# nexidoo_complete_theme — PROGRESS

A backend theme for Odoo 18 Community. It provides:
- an apps overlay (or a sidebar);
- app tabs above the navbar;
- per-user designs and accent colours, chosen from the 🎨 systray menu;
- a token-based restyle of the web client.

It is not the website theme `custom_nexidoo/theme_nexidoo_complete_theme`.

## State (2026-12-01)

| Where | Version | Notes |
|---|---|---|
| **Git repo of record**: `~/odoo-dev-data/addons/nexidoo_complete_theme` | **18.0.1.6.4** | Develop here: it is outside the live addons_path. History from 1.2.0 was rebuilt from saved snapshots on 2026-12-01 (1.3.0, 1.6.1 and 1.6.2 had no snapshot). |
| Staging `/opt/odoo/nx_staging/nexidoo_complete_theme` | 18.0.1.6.3 | Used for the upgrade-before-rsync deploys (`upgrade_dbs.sh`). |
| Live `/opt/odoo/custom_themes/nexidoo_complete_theme` | 18.0.1.6.2 files, 1.6.3 once the user rsyncs (2026-12-01) | Read by every DB. Its own `.git` is stale: 2 commits from October. |
| Databases (65: 61 non-prod plus yess, unigenius, zeno-edge, figma) | 18.0.1.6.3 data | Upgraded 2026-11-28 via `upgrade_dbs.sh`. Harbour is the shared default. |

The 6 upgrade runs marked CHECK (demo-check, template-nexidoo-learning-center, dashboards, yess-demo-old, nexidoo-dev, yess-test) failed on problems that existed before and are not this module's:
- missing `nexidoo_industry_bakery`;
- a stale `theme_nexidoo_complete_theme` record;
- `nb.migration.wizard has no table`.

### 18.0.1.6.4: built and tested, not deployed
- The **"Dark Mode" preset is renamed "Slate"**. It is a slate accent (#56657e), not a dark scheme. The user approved the rename on 2026-12-01. Migration `18.0.1.6.4` renames it by xmlid, and only while it still has the shipped name. Users who picked it keep it.
- **Sidebar mode:**
  - Focus trap. Escape closes an open flyout first, then the sidebar.
  - Each app with menus gets a chevron button that opens its flyout by click, tap or keyboard (Enter, then Tab into the items). Opened that way, the flyout stays open when the pointer leaves. Hover still works as before.
  - The flyout opens on the left in RTL, and the chevron flips (`.o_rtl`).
- **No start-up RPC:** the app order comes with the page (`session_info['nexidoo_app_positions']`), so the navbar renders without waiting for `get_user_app_positions`. Older cached pages fall back to the RPC.
- The focus trap is shared (`apps_menu_tools.trapFocus`) between the overlay and the sidebar.
- **Apps overlay state is per user, no longer per device** (reported by the user 2026-12-01):
  - Recents and the All apps List/Kanban choice used to live in localStorage. They are now in a second sentinel row of `user.app.position`: `menu_id = -1`, JSON in `category`, alongside the layout row `menu_id = 0`. No new column.
  - Recents are pushed on every app change (`push_recent_app`, server time, no write when unchanged). An old browser's entries are merged once (`merge_recent_apps`) and removed from localStorage.
  - App order: the overlay re-reads positions on every open, and the sidebar re-reads them when it opens, so a change on another device shows without a reload. Before, positions were read once per page load, so other devices showed the old order.
  - The overlay now loads everything in one call (`get_overlay_data`), instead of 3 calls.
  - `_own_rows` is `menu_id > 0`, so neither sentinel row counts as an app.
- **Shorter Recent row** (user's choice: "smaller tiles"): the panel is 160 → 128 px and the tiles 97 → 76 px. The icon is 40 px on a 44 px plate (was 32 on 40). The time and "Current" text are visually hidden but kept for screen readers and in the tile tooltip ("Contacts · 4 minutes ago"). The current tile shows by its colour.
- **Removed dead files** (never loaded; they are still in git history):
  - `wcolpick.js`, `sidebar_menu.js`, `ui_context.js`;
  - the `control_panel`, `search_panel` and `hotkey` components, `views/form`, `xml/sidebar.xml`;
  - 8 unused SCSS files, an unused SVG;
  - every `.bak` / `.backup`.
- **Verified on the throwaway DB `zz_ntheme_tmp`**, now dropped:
  - installed 1.6.3 from staging, then ran `-u` to 1.6.4 with tests. The migration logged `preset 'Dark Mode' renamed to 'Slate'`. **35 tests, 0 failed** on the final run (the app-tabs tour is skipped, see Open);
  - in headless Chromium, 18 checks passed: 0 positions RPC on load; focus trap both ways; Enter opens the flyout; Tab moves into it; Escape closes the flyout, then the sidebar, with focus restored; tap and hover; a submenu link navigates; RTL positioning; 80 Tabs stay inside the overlay; 0 console errors.
  - In two browser profiles (two "devices", same user): device B saw A's recents, A's List choice, and A's card and app order. An old localStorage entry was merged and removed. A, without reloading, saw B's recents on the next open. 0 console errors.
  - The scripts are `check_sidebar.js` and `check_devices.js` in the 2026-12-01 session scratchpad.

### Deploy 1.6.4 (the user runs the sudo steps)
The migration has to run, so upgrade every DB first, as for 1.6.x. There are no new columns, so a live swap in the middle would also be harmless.
```
# 1. stage (after the 1.6.3 rsync is done; staging is the rsync source)
rsync -a --delete --exclude .git --exclude __pycache__ ~/odoo-dev-data/addons/nexidoo_complete_theme/ /opt/odoo/nx_staging/nexidoo_complete_theme/
# 2. upgrade every DB (about 75 s each); prod is in the list, so ask first
sudo -u odoo /opt/odoo/nx_staging/upgrade_dbs.sh $(cat /opt/odoo/nx_staging/dbs-prod.txt /opt/odoo/nx_staging/dbs-nonprod.txt)
# 3. swap the live files. --delete removes the dead files; --exclude keeps the live .git
sudo rsync -rlt --delete --exclude .git --exclude __pycache__ /opt/odoo/nx_staging/nexidoo_complete_theme/ /opt/odoo/custom_themes/nexidoo_complete_theme/
sudo chown -R odoo:odoo /opt/odoo/custom_themes/nexidoo_complete_theme
sudo systemctl restart odoo
```
Afterwards, check that `latest_version` is 18.0.1.6.4 on zeno-edge (MCP, `ir.module.module`) and that the 🎨 menu shows "Slate".
- `upgrade_dbs.sh`'s header comment still says 1.6.3. It is generic, so only the comment is out of date.

## Open
- **App tabs tour has never passed.** It was skipped every run because `websocket-client` isn't in the venv; the one run on 2026-11-26 failed with "isTourReady falsy". Run it in a cloud session or with websocket-client installed.
- **Phone layout:** the core mobile burger menu isn't themed. That belongs to the Nexidoo mobile project (`~/nexidoo-mobile`, `nexidoo_mobile`, design awaiting approval 2026-12-01), which uses 1.6.3 as its baseline.
- **`app.folder` model:** folders were removed from the UI in 1.6.2, but `models/app_folder.py`, its ACL and record rule, and the users' folder rows remain. Dropping the model needs a migration; decide whether old folders should become categories first.
- **Apps overlay:** on open it makes 1 data call (`get_overlay_data`) plus `hasGroup`. It also pushes the current app to recents on every app change: one small write per switch, none when the app is already first.
- **Apps overlay fonts:** it loads Bricolage Grotesque + Inter from Google Fonts. Some customers may need a self-hosted or system-font option (GDPR).
- `apps_menu.scss` still has a few `.nexidoo-app-folder` / folder-drop-zone selectors from the folder days.
- **Never answered by the user (Nov 28):**
  - a "Communication" split of Productivity;
  - List-view dragging in All apps;
  - a real field for the category layout instead of the `menu_id=0` sentinel row;
  - the sidebar's readability on dark designs;
  - whether the drag scroll-jump is gone (it couldn't be reproduced headless).
- **App tabs:**
  - going back via the breadcrumb from a form loses the list's filters;
  - switching tabs reloads the app (0.6–1.2 s). The user chose "keep it as is for now" over keep-alive tabs.
- **Left to core:**
  - a few core rules bake the default accent with `!important` (`.btn-link.btn-primary:hover`, colorlist);
  - editor, product configurator and accounting screens keep the default navy.
- **Debranding leftover from 1.0:** the old install hook rewrote "odoo" to "nexidoo" in mail.template bodies. On yess and unigenius, core templates may still have broken `/nexidoo/…` links. Fix with "Reset Template" (mind en_GB copies). Not checked.

## Rules learned
- **Never edit the live copy.** Every file under `/opt/odoo/custom_themes` is read by about 65 DBs, prod included.
- **Upgrade every DB before you rsync** when a change adds stored fields: `session_info` reads `nexidoo.theme.config` on every backend page. A too-early swap on 2026-11-28 (11:51) broke backends on the DBs that weren't upgraded yet.
- **Test a migration on a DB at the old version.** Install the old version from staging, then `-u`. Rewinding `latest_version` skips new noupdate records.
- `--test-enable` binds HTTP even with `--no-http`: pass alternate ports (`--http-port`/`--gevent-port`) and `--db-filter`.
- **The design (user feedback, 2026-11-28):**
  - keep each theme's identity colour: the drawer stays accent-coloured, darkened server-side until white text reaches 5:1, with white cards and icon plates;
  - fix contrast inside the colour, never neutralise it;
  - designs are set only from the 🎨 menu;
  - each design's top bar stands apart from the page;
  - Harbour is the default.
- Odoo 18 marks RTL with `body.o_rtl` (start.js), not `dir`. Inline styles from JS must handle RTL themselves, because rtlcss only flips stylesheets.

## Version history

| Version | Date | What |
|---|---|---|
| 1.1.0 | 2026-10-27 | Rebranding and Enterprise hiding removed (left to dedicated modules). Themes made per-user (`res.users.nexidoo_theme_id`). Bot stays "Nexi". |
| 1.2.0 | 2026-10-28 | Accent-only redesign: `--nx-*` tokens bridged into core `--bs-*` / `--NavBar-*` / `$o-*`, dark scheme, server-derived contrast, `session_info` delivery, a set of JS fixes. Live on 15 non-prod DBs on 10-28. The full October code review and design notes are in the git history (commit "18.0.1.2.0", file PROGRESS.md). |
| 1.3.0 | 2026-11-26 | App tabs: each app in its own tab, keeping breadcrumbs and record, 12-tab LRU per window. Edited in the live path. |
| 1.4.0 | 2026-11-26 | Tabs above the navbar, drag to reorder, search filters kept per tab, inactive-tab shade, `--nx-app-tabs-height` offsets. |
| 1.5.0 | 2026-11-27 | New apps overlay: Recent, folders, categories, Edit mode, focus trap, arrow keys, Alt+H, five `data-theme` palettes. JS/SCSS only. |
| 1.6.0 | 2026-11-28 | Fields `nexidoo.theme.config.design` and `user.app.position.category`. Five design presets: Night, Paper, Harbour, Mist, Signal. 🎨 menu split into Designs / Accent colours. All apps List/Kanban. Night as default. |
| 1.6.1 | 2026-11-28 | Single-default fix. Kanban as category cards. Apps-module categories plus user categories. Card layout in a `menu_id=0` sentinel row. `MERGED_CATEGORIES`. Drawer contrast via `_drawer_color`. |
| 1.6.2 | 2026-11-28 | Harbour as default (keeps an admin's choice). Folders and Edit mode removed. Recent row of 8. Masonry cards. Drag scroll guard. |
| 1.6.3 | 2026-11-28 | Migration repairs presets stuck on `design='accent'` (happened on zeno-edge). All 65 DBs upgraded. |
| 1.6.4 | 2026-12-01 | Slate rename. Sidebar focus trap, keyboard, touch and RTL flyout. Start-up RPC removed. Dead files removed. Overlay recents, view and order per user, not per device. Shorter Recent row. Not deployed. |
