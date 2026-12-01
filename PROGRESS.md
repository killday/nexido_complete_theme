# nexidoo_complete_theme — PROGRESS

Backend theme for Odoo 18 Community: apps menu (drawer or sidebar), per-user colour themes picked from the systray, and SCSS restyling of the web client. Not the website theme `custom_nexidoo/theme_nexidoo_complete_theme`.

## State (2026-10-28)

- **Version:** 18.0.1.1.0, which removed the rebranding and the Enterprise hiding and made themes per-user. The migration is in `migrations/18.0.1.1.0/` and the tests are in `tests/`.
- **Testing:** verified only on a clone of `ntheme`.
- **Deployment: effectively LIVE without `-u`** (found 2026-10-28). The module sits in the live service's addons_path, so every file edit reaches all 17 installed DBs, prod `yess` and `unigenius` included, once workers recycle. Their DB data is still at the old version: `-u` never ran there.
  - Incident on yess: a half-edited bundle failed to compile (11:42), then 2 requests failed with `Invalid field 'theme_font_color'` (stale browser JS calling the new Python, 11:48 and 11:53). Since 11:54 yess serves the 1.2.0 assets and the error hasn't recurred.
  - Pending the user's decision: finish the deploy (`-u` per DB plus restart) or roll back the live files and move development out of the live path.
  - Never run `-u` on prod without the user asking.
- **Git:** nothing committed.

**Next phase: the modern admin redesign.**

Work in the `theme` profile (`claude-theme`). Steps:

1. Critique the current look with odoo-frontend, impeccable and ui-ux-pro-max, using screenshots from a throwaway clone DB.
2. Propose a design direction and wait for the user's OK.
3. Implement it as tokens and overrides of core `$o-*` / `--o-*` / `--bs-*` / `--NavBar-*` variables.
4. Verify that the bundles compile, grep the compiled CSS for the new rules, and compare before/after screenshots.

Throwaway DB recipe: memory `odoo-throwaway-test-db`.

---

## Code review of the backend UI layer (2026-10-28, odoo-code-reviewer)

The Odoo 18 claims were checked against `/opt/odoo/odoo-server`. All paths are relative to the module.

**Summary**

- Per-user colours only reach the navbar gradient and `.btn-primary`. Links, checkboxes, tabs, toggles, the statusbar and focus rings all stay core `#71639e`.
- The SCSS `$o-*` overrides do nothing.
- The drawer sits above Odoo's notifications and dialogs.
- `login.scss` restyles every frontend page on DBs without `website`.
- About a third of the loaded CSS is dead code.

### 0. File map

**Loaded in `web.assets_backend` (manifest order)**

| File | Lines | Purpose |
|---|---|---|
| scss/variables.scss | 79 | `$nexidoo-*` palette and `$o-*` overrides (the overrides do nothing, see 1) |
| scss/backend.scss | 238 | `:root` vars, navbar gradient, `.btn-primary` / `.btn-secondary`, kanban/dashboard tweaks |
| scss/theme_accent.scss | 9 | `$bg_white`, `$f_color`, … for apps_menu.scss |
| css/wcolpick.css | 1121 | Dead: no JS or markup uses it |
| css/theme_selector.css | 242 | Systray theme panel, about 80% dead selectors |
| components/ui_context.js | 47 | Dead: never imported |
| components/apps_menu_tools.js | 37 | Icon URL helper |
| components/apps_menu_item/* | 102/38/175 | App tile or row, drag-drop |
| components/app_folder/* | 62/35/90 | Folder tile |
| components/searchbar/* | 276/88/211 | Fuzzy app and menu search |
| components/apps_menu/* | 544/193/848 | Drawer, sidebar, folder modal, WebClient patch, `web.NavBar.AppsMenu` override |
| js/theme_service.js | 95 | `find_active` RPC, sets CSS vars and inline styles |
| js/systray_theme_menu.js + xml/systray_ext.xml | 268/106 | Systray theme picker |

**Loaded in `web.assets_frontend`:** variables.scss and scss/login.scss (147).

**Views:** views/layout.xml adds a viewport meta and Google Font to `web.layout`, and early CSS vars to `webclient_bootstrap`.

**Not loaded (dead on disk):**
- scss/theme.scss (1679, Poppins, 390 `!important`)
- scss/backend_modern_rebuild.scss (1330): an unused `--nx-space/radius/shadow/control-height` token layer for list/form/control panel, 299 `!important`
- scss/web_responsive.scss, theme_extras.scss, control_panel_fix.scss, sidebar.scss, navbar_apps.scss, websiteui.scss
- js/wcolpick.js, js/sidebar_menu.js, js/theme_service.js.backup
- xml/sidebar.xml (references the deleted `img/logo.png`)
- components/control_panel/*, components/search_panel/*, components/hotkey/*
- views/form/form_controller.*
- apps_menu.scss.bak
- `__manifest__.py.backup` / `.bak`

### 1. Correctness bugs

**Assets and colour flow**

1. **The `$o-*` overrides in variables.scss:63-75 and theme_accent.scss:4 never reach core.** The file compiles after `web._assets_primary_variables`, so the values instead leak into modules loaded later, depending on load order. Fix: load it `('before', 'web/static/src/scss/primary_variables.scss', …)` in `web._assets_primary_variables`.
2. **The early `<style>` vars in layout.xml:19-24 are overridden** by backend.scss:7-11 (`#2b4cf2`), so the colours flash until JS runs. The early block also sets the drawer colour to main and no font colour.
3. **The theme colour never reaches `--bs-primary`, `--bs-link-color` or `$o-action`.** Links, checkboxes, toggles, tabs, statusbar, facets, `.btn-outline-primary`, `.btn-link`, `.text-primary`, list selection and focus rings all stay purple.
4. **`view_font_color` does nothing.** Its only consumer (backend.scss:19-37) targets Enterprise markup.
5. **`--nexidoo-theme-secondary-color` is never set,** so the folder modal header (apps_menu.scss:773) is always `#667eea→#764ba2`.
6. **`.btn-primary:hover/focus` ignores the theme:** a fixed blue gradient and white text (backend.scss:162,165).
7. **theme_service.js:56-74 and systray_theme_menu.js:109-121 write inline styles** on the `.btn-primary` elements that exist after 100 ms. This kills `:hover`, misses later buttons, and the navbar style is beaten by an `!important`. The logic is duplicated in both files.
8. **Menu type storage is mismatched.** apps_menu.js:39 reads `localStorage`, while the service and systray write `sessionStorage`. The server value is ignored, so a new device always gets the drawer.
9. **Boot is blocked by about three sequential RPCs:** the theme service `start()`, then AppsMenu and systray `onWillStart`. Fix: put the theme, menu type, positions and folders into `session_info` (ir_http.py already does part of this).

**OWL / Odoo 18 markup**

10. **Sidebar submenu click clears the current app.** apps_menu.js:248-252 builds the menu without `appID`. Fix: pass `this.menuService.getMenu(child.id)`.
11. **`getMenuItemHref` (apps_menu.js:233-239) builds the old `#menu_id=…` URL.** Odoo 18 uses `/odoo/${actionPath || 'action-'+actionID}`. Also, apps_menu_item.xml:19 is missing `.prevent`, which adds a junk history entry.
12. **apps_menu_tools.js:14-24 can crash** on a 3-part `webIcon`: `iconData` is null and the code calls `iconData.startsWith`. In 18, `webIconData` is already usable, so return it as is.
13. **Clicking an app in search results only re-filters** (searchbar.xml:43). The results list and the filtered grid both render, so every app shows twice.
14. **Escape doesn't close the drawer:** searchbar.js:199-202 calls `stopPropagation`, and the `useHotkey` at apps_menu.js:78 has no `isAvailable`.
15. **The sidebar backdrop is styled but never rendered,** so there is no outside-click close.
16. **Dead selectors for Odoo 18 navbar markup:**
    - backend.scss:77-136 (`> li > a`, `.show .dropdown-toggle`, `.o_main_navbar .dropdown-menu`; dropdowns are popovers now)
    - `.o_main`, `.oe_kanban_card_fancy`, `.o_dashboard .o_inner_box`, `.old_btn_primary`
17. **Section menus have no hover, focus or open state** (backend.scss:56-75 `transparent !important`). Fix: use the `--NavBar-entry-*` vars from core navbar.scss:153-175.
18. **The theme font colour misses several navbar parts:** `.o_nav_entry`, `.o_menu_toggle` and the breadcrumbs button. The drawer, sidebar and search text are hardcoded white, which breaks the black-text Orange preset.
19. **backend.scss:151,199 turn the save/discard icons (btn-light) into a gradient pill and a purple chip.**
20. **`.btn-primary { padding: 10px 20px; border: none }` (backend.scss:155)** breaks btn-sm/lg sizes and row alignment.
21. **`.btn-secondary` is defined twice** (backend.scss:174-187 vs 199-209). The `#4e1a70` purple wins everywhere.
22. **z-index is above core layers:** the drawer and sidebar use 30000 and the folder modal 50000. Toasts, error dialogs and the command palette render underneath. Use `$zindex-modal` / `$zindex-offcanvas`.
23. **Sidebar item rules conflict** (apps_menu.scss:271-335 vs apps_menu_item.scss:105-141), and `.nexidoo-sidebar-submenu-item` is defined twice.

**Responsive and mobile**

24. **On `env.isSmall`, core renders its own burger menu, which is not themed.** The drawer's mobile `@media` rules and the folder bottom sheet never apply.
25. **The sidebar flyout breaks in RTL and on touch/keyboard:** it uses an inline `left:` (apps_menu.js:97) and is hover-only.

**Global leaks**

26. **login.scss is unscoped:** `.container`, `.card`, `label`, `.btn-primary`, `.alert` and `input.form-control`, all with `!important`, in `web.assets_frontend`. On DBs without `website` it restyles portal, signup, survey and payment pages.
27. **Category `'Theme/Backend'` makes website treat this as a website theme.** Its frontend assets are dropped from website bundles, and it may appear as a selectable theme. Use `'Themes/Backend'` or `'Extra Tools'`.
28. **layout.xml:5-6 adds a second viewport meta with `user-scalable=no` to every page** (no pinch-zoom, WCAG 1.4.4), and loads an unused Poppins font.

**Dark mode**

- `web_dark_mode` exists, and `web.assets_web_dark` includes this bundle, but there is no `.dark.scss`.
- White surfaces stay white: the `.btn-secondary` base, folder modal, sidebar flyout and `.menu_type_select`.
- The "Dark Mode" preset only recolours the navbar.

**Dead weight loaded on every page:** wcolpick.css (about 27 KB), ui_context.js (global resize listeners), most of theme_selector.css (including a global `.theme-active {display:none !important}`), and the sidebar folder styles (apps_menu.scss:407-460).

### 2. Design-system problems

**No single colour source of truth.** The defaults disagree:

| Where | Main | Second colour |
|---|---|---|
| `$nexidoo-primary` | `#2b4cf2` | |
| Data default theme | `#1e3a8a` | `#3b82f6` |
| Model field defaults | `#2B4CF2` | `#7C5AB8` |
| `theme_defaults()` | `#1e3a8a` | `#3b82f6` |
| CSS fallbacks | `#1e3a8a` | `#3b82f6` (`#667eea` in the modal) |
| Systray fallbacks | `#2B4CF2` | `#7C5AB8` |

**Other problems**

- About 184 hex/rgba literals in the loaded SCSS (71 in apps_menu.scss): off-palette Tailwind green, red and greys, and Bootstrap 4 `#007bff` / `#28a745`.
- Radii have no scale: 3, 4, 6, 7.5, 8, 12, 16, 20, 999px and 50%. Core uses 4 / 3 / 6px.
- Spacing mixes px, rem and %, with no tokens.
- The theme fights core with `!important` and `background` shorthand instead of `--NavBar-entry-*`, `--bs-btn-*` and `--bs-primary(-rgb)` / `--bs-link-color(-rgb)`. There are 78 `!important` in loaded files (42 of them in login.scss).
- `transition: all` appears about 20 times.

**Contrast**

| Pair | Ratio |
|---|---|
| Fresh Green `#6fb702` + white | 2.5:1 |
| Fresh Green gradient end `#87D428` + white | 1.8:1 |
| Default gradient end `#3b82f6` + white (where the systray sits) | 3.7:1 |
| Bright Orange drawer, white text | 2.2:1 |

There is no contrast check when users pick colours.

**Focus**

- `.btn-primary:focus` replaces the `:focus-visible` ring.
- The apps button uses `outline:none` with a white 30% ring.
- The search input uses `outline:none`.
- `translateY` on `:focus` sticks after click.

**Accessibility**

- Folders are `role=button` with no `tabindex` or keys.
- The folder remove button is visible on hover only.
- Icon-only close and clear buttons have no accessible names.
- The search input has no label.
- The drawer is not `role=dialog`, has no focus trap and doesn't restore focus.
- The folder name uses `prompt()`.
- Notifications are not wrapped in `_t`.

### 3. What looks dated

- **Navbar:** a 135° two-stop gradient with a shadow. Entries lift 1px with 6px white chips, while section entries get no feedback. The 40px bordered, shadowed apps button is cramped in a 46px bar.
- **Buttons:**
  - Gradient primary buttons with a glow and a 2px lift, about 40px tall at weight 600, much larger than Odoo 18's compact controls.
  - Solid purple secondary buttons, so Discard looks as loud as Save.
- **Effects:**
  - Heavy shadows (`0 8px 24px rgba(0,0,0,.2-.3)`).
  - `text-shadow` on labels and titles.
  - `backdrop-filter` on tiles over an opaque gradient, which costs GPU and shows nothing.
  - Bouncy hover transforms (-5px lift, scale 1.02 and 1.1).
- **Typography:** no type system. Sizes are ad-hoc (.75–1.75rem) and Poppins is loaded but never used.
- **Drawer:**
  - A full-screen saturated gradient, with "Applications" as an h2 with text-shadow.
  - Three different left edges, 2rem gaps and translucent tiles.
  - A `grab` cursor on every tile.
  - The search results duplicate the grid.
- **Sidebar:** an overlay with no backdrop that must be reopened after each navigation. There is no docked or collapsible rail and no push layout.
- **Control panel, list and form:** stock Odoo 18 under a gradient header, apart from the broken save/discard chips and the oversized primary buttons. The unused `backend_modern_rebuild.scss` holds an attempted restyle.
- **Kanban:** a 4px radius plus a shadow on top of core's bordered flat cards gives a double edge.

---

## Redesign (2026-10-28): implemented as 18.0.1.2.0; files are live on all installed DBs, no -u run (see State)

**Approved direction:**
- Solid accent navbar, with text white or near-black picked automatically.
- Themes store **one accent only**: `theme_font_color`, `view_font_color` and `drawer_bg_color` are dropped.
- Scope: visual layer, accent wiring, and the fixes the look depends on.
- Font: system stack.

**Critique before the work:** impeccable, dual-agent, scored 19/40.

### How it is built
- **`scss/primary_variables.scss`:** `!default` bright-scheme `$o-gray-*`, the default accent and the 4/6/10px radius scale. Loaded `before` core `primary_variables.scss` from **`web.assets_backend`**, not `web._assets_primary_variables`, so website and portal are untouched.
- **`scss/primary_variables.dark.scss`:** plain assignments in `web.assets_web_dark`, so it wins over web_dark_mode's `!default` file in either order.
- **`scss/tokens.scss`:**
  - `--nx-*` tokens, derived with `color-mix()`, branching on `$o-webclient-color-scheme`.
  - The bridge into Bootstrap's runtime vars. **Odoo compiles BS 5.3.3 with an empty `$prefix`**, so the vars are `--primary`, `--link-color(-rgb)`, `--btn-*`. Always write `--#{$prefix}…`.
- **`scss/backend.scss`:** values only, at core's own selectors:
  - navbar `--NavBar-*` and badges;
  - `--btn-*` for primary, outline and link buttons, and the active state of neutral buttons;
  - an "accent reach" list of core rules that compile `$o-action` / `$o-component-active-*`;
  - overlays, tabular numerals, `::selection` / `caret-color` / `accent-color` / scrollbars.
  - 0 `!important`.
- **Server-side derivation:** `theme_config.accent_tokens()` / `css_variables()` derive `--nx-on-accent`, `--nx-ink` (on light) and `--nx-ink-dark`, each ≥ 4.5:1 (tested).
- **Delivery:** the variables arrive via `session_info['nexidoo_theme']`, an early `<style>` in `webclient_bootstrap` (no flash) and `theme_service.js`. Start-up needs no RPC and there is no inline-style pass.
- **JS fixes:**
  - menu type comes from the server through the service's reactive state, not local/sessionStorage;
  - Odoo 18 `/odoo/…` hrefs with `.prevent`;
  - sidebar submenus keep `appID`;
  - Escape clears the search first, then closes;
  - focus returns to the apps button;
  - choosing an app in search results opens it, and the grid is hidden while results show;
  - sidebar backdrop;
  - z-index on Bootstrap's offcanvas/modal layers;
  - keyboard-operable folders, accessible names, `aria-current`;
  - the icon helper no longer crashes on 3-part `webIcon`;
  - `_t()` on notifications.
- **Systray picker:** preset swatches, one accent input with live preview, a Drawer/Sidebar switch, New theme / Delete / Reset to default. Themes load lazily on open.
- **Removed:**
  - from the bundle: wcolpick.css, theme_selector.css, variables.scss, theme_accent.scss, login.scss (the unscoped frontend leak) and ui_context.js;
  - from views: the second viewport meta with `user-scalable=no` and the Poppins link.
- Category is now `Themes/Backend`.

### Verified (throwaway DB `zz_ntheme_tmp`, server :18999, data dir in the session scratchpad)
- `-u` with tests: 9 tests, 0 failed.
- Light and dark bundles compile. Each one was grepped for the new rules: tokens, bridge, buttons, navbar, statusbar, inputs, z-index, tabular numerals and reduced motion all present, with 0 `!important`, 0 gradients and 0 `transition: all`.
- The theme CSS is about 25 KB, and the bundle is about 80 KB smaller.
- Live contrast measured in the browser for 3 accents:
  - navbar and primary button text: 10.36 (navy), 7.15 (green), 8.05 (orange);
  - links and tabs: ≥ 5.36.
- Drawer z 1045 < notifications 1055. 0 inline button styles.
- The impeccable detector is clean on the changed files.
- Before/after sheets for 9 views are in the session scratchpad `compare/`. The harness is `shots.py` (`THEME=<id>` picks a preset; `measure` prints contrast).

### Left open (deliberately out of scope or core)
- Core rules that bake the default accent with `!important` (`.btn-link.btn-primary:hover`, colorlist) or sit in editor, product configurator or accounting screens. These keep the default navy.
- The drawer has no focus trap. Folder naming still uses `prompt()`. The RTL/touch flyout positioning is unchanged. The core mobile burger menu gets the tokens but isn't redesigned. AppsMenu still makes 2 RPCs on start (positions, folders).
- Dark mode needs web_dark_mode, which flips `$o-white` / `$o-black`.
- The "Dark Mode" preset name collides with real dark mode; renaming it needs the user's OK.
- **UI copy changed:** "Applications" became "Apps", "Create Folder" became "New folder", and the empty states were reworded.
- Dropped columns stay in the DB; the ORM doesn't drop them.
- The old dead files listed in §0 are still on disk.
- **Deploy:** `-u nexidoo_complete_theme` per DB plus a restart. Ask before prod (yess, unigenius). The throwaway DB is still up: drop it via `exp_drop` and remove the data dir.

### Follow-up (2026-10-28, after the yess incident): work moved to `~/odoo-dev-data/addons/nexidoo_complete_theme`
- From now on, develop in that copy, outside the live addons_path. The throwaway server uses `--addons-path` with it first; the list is in the session scratchpad `addons_path.txt`. Copying it back to `/opt/odoo/custom_themes/` **is** the deploy step.
- **Fixed in the dev copy only. The live copy still has these bugs:**
  - **Render loop in the drawer search:** `_computeResultOffset` alternated the offset between -1 and 0 when there were no results.
  - **Broken icons:** core gives the default icon as `data:image/png;base64,/web/static/img/default_icon_app.png`. `getWebIconData` now unwraps it, and the search bar uses it.
  - Measured after the fix: 0 DOM mutations while idle.
- **Drawer and sidebar get their colour back,** at the user's request: an accent gradient to `--nx-accent-deep`. The server derives that second stop away from the text colour, so labels stay ≥ 4.5:1 (tested). In the dark scheme it is a muted gradient of accent tint over dark.
- Tests: 9 pass.

### Deploy (2026-10-28, approved by the user)
- **12:59:57:** the dev copy was synced to live and `odoo.service` restarted (by the user), so all workers run the same code.
- **13:00–13:11:** `-u nexidoo_complete_theme` ran on all **15 non-prod DBs**, now at 18.0.1.2.0. It went through `/saas_operator/execute_kw` → `button_immediate_upgrade`, which runs as `odoo`; the CLI `-u` as killday fails on filestore permissions. Script: `upgrade_via_operator.sh` in the session scratchpad.
  - Both migrations ran.
  - Presets moved to the lighter accents: Default `#2b4cf2`, Deep Purple `#7c3aed`, Dark Mode `#56657e`.
  - The obsolete views `code_custom_layout` and `login_form_custom` were deleted.
  - No errors from this module in the live log.
- Also in this round: translucent plates behind drawer tiles, and a softer gradient (deep stop at 22%).
- **Still pending, waiting for the user's check:** prod `yess` and `unigenius`, still at 18.0.1.0.0 data. Run `upgrade_via_operator.sh yess unigenius`.
