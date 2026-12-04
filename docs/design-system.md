# Design system

The look of the whole tool, taken from the Figma file "version-control-prototypes". Every screen uses it: the
projects page, the drawing page, its menus, bars and dialogs.

**Where it lives**
- **Tokens:** the first `:root` block of `src/style.css`. Every colour, text style and corner comes from there.
- **GPU colours:** `src/ui/designTokens.ts` holds the colours the GPU draws over the canvases (selection
  outline, arrows), mirroring the CSS tokens.
- **Guard:** `src/designSystem.test.ts` fails when a rule writes a colour, font size, font family or corner
  radius inline. It also fails when a token is missing from this page, or when a GPU colour drifts from its
  CSS token.

**Adding something new**
1. Build it from the components below. Copy the closest existing rule rather than inventing new sizes.
2. If the design really needs a value no token has, add a token to `:root` with a comment saying what it is
   for, and add it to this page. Then use it.
3. Measurements specific to a Figma frame (a 13 px inset, a 249 px card) stay as px. Everything that is a
   colour, a text style or a corner is a token.

The paint the user draws with, the colour picker's gradients and thumbnails are content, not part of the
system.

## Colour

All colours are for a dark interface. Surfaces get lighter as they sit higher: a card is lighter than its
menu, and a field is lighter than its card.

| Token | Value | Use |
|---|---|---|
| `--color-surface` | #1e1e20 | Top bar, tool rail, menus, dialogs, bottom bars, callouts, projects page background |
| `--color-raised` | #2b2b2e | Cards and buttons on a surface; the workspace behind the canvases |
| `--color-field` | #3a3a3c | Text fields, dropdowns, slider tracks |
| `--color-pressed` | #48484d | An icon button while pressed or on (the current tool) |
| `--color-selected` | #163c62 | The selected card: layer, canvas, version, brush |
| `--color-ink` | #000 | A button inside a card while pressed |
| `--color-border` | #555556 | The 1 px outline of menus and dialogs |
| `--color-line` | #808082 | Dividers, slider thumbs, control outlines, project card outlines |
| `--color-text` | #fff | Values, card titles, text on a colour |
| `--color-text-secondary` | #c0c0c0 | Menu titles, labels, button text, the project name |
| `--color-text-faint` | white at 65% | Canvas names that aren't selected |
| `--color-on-warning` | #1c1c1e | Text on the warning colour |
| `--color-accent` | #0086ff | On or active controls, slider fill, the selection, arrows and handles |
| `--color-accent-faint` | accent at 85% | The ring of a connection handle at rest |
| `--color-open` | #2b69e3 | The 2 px inner outline of a top-bar or rail button whose menu is open |
| `--color-danger` | #b3261e | A destructive button once armed ("Delete for good") |
| `--color-danger-text` | #ff6b61 | A destructive item in a list menu; an arrow whose source was deleted |
| `--color-warning` | #ff9f0a | Message text (banners), the off-screen undo pill, the undo highlight on a canvas |
| `--color-warning-faint` | warning at 20% | The background of a notice inside a menu |
| `--color-paper-preview` | #d9d9d9 | A stand-in for paper (the paint bucket's preview) |
| `--color-checker-light`, `--color-checker-dark` | #eee, #bbb | The checkerboard behind transparent thumbnails |
| `--color-scrim` | black at 50% | Behind a modal dialog |
| `--color-hover` | white at 8% | A transparent button while its menu is open |

**Shadows**
- `--shadow-menu`: menus and dialogs.
- `--shadow-lifted`: something picked up (a layer being dragged) or floating over the canvas (the undo pill,
  the loupe).

A disabled control is drawn at 40% opacity. A whole disabled area, such as the tool rail during a version
preview, is drawn at 50% on a half-transparent surface.

## Type

One family everywhere: Hiragino Sans (`--font-ui`), falling back to the system font where it is missing.
`--font-mono` is only for the HUD's numbers. Set text with a whole style, `font: var(--text-…)`, never with
`font-size`. A weight may be changed after it: 400 regular, 500 medium, 600 bold.

| Token | Size / line | Use |
|---|---|---|
| `--text-display` | 24 / 36, medium | Page titles (Projects), empty states |
| `--text-title` | 20 / 30 | Menu and dialog titles |
| `--text-large` | 16 / 24 | Top bar (back button, project name in medium), projects page buttons and card names |
| `--text-body` | 14 / 21 | Menus' running text, card titles, bottom bars, callouts, messages, list-menu items |
| `--text-small` | 12 / 18 | Buttons, fields, dropdowns, labels, meta lines, canvas names, badges |
| `--text-mono` | 11 / 16 mono | The HUD |

**Text colour**
- Labels and button text: `--color-text-secondary`.
- Values the user set (a size, a name in a field, a card title): `--color-text`.
- Selected or emphasised text goes to `--color-text` and weight 600, like the selected canvas's name.

## Shape and size

| Token | Value | Use |
|---|---|---|
| `--radius-sm` | 4 px | Menus, dialogs, the tool rail, text buttons, fields, dropdowns, thumbnails |
| `--radius-md` | 8 px | Cards, icon buttons, bottom bars, callouts, slider bars, swatches |
| `--radius-lg` | 24 px | Project cards |
| `--radius-pill` | fully round ends | Badges, the undo pill |
| `--touch-target` | 44 px | The least a finger target may be, even when what is drawn is smaller (pad it) |
| `--button-height` | 34 px | A text button |
| `--field-height` | 31 px | A text field or dropdown |
| `--top-bar-height`, `--rail-right` | 71 px, 78 px | Where the canvas area starts: below the top bar and right of the rail |

**Spacing**
- Steps of 4 px: 4, 8, 12, 16, 20, 24.
- 6 px between buttons in a row or a grid of buttons.
- 8 px between cards, and between a label and its control.
- 16 px between sections of an open card.
- 20 px inside a menu's edge.
- Where a Figma frame gives an exact value, use it.

## Components

Each component names the rule that defines it in `src/style.css`. Reuse that rule (add your selector to it,
or nest inside it) rather than restyling.

**Icon button** (`.icon-button`)
- 47 × 44 on `--color-raised` with `--radius-md`, holding a 32 px icon at 80% opacity.
- Pressed or on: `--color-pressed`.
- Its menu open: a 2 px `--color-open` inner outline.
- Used in the top bar and the tool rail.

**Top bar** (`.top-bar`)
- `--color-surface`, 71 px tall.
- The back button is `--text-large`; the project name is `--text-large` medium in `--color-text-secondary`.

**Tool rail** (`.tool-rail`): a 60 px column on `--color-surface` with `--radius-sm`, holding icon buttons,
the colour swatch and the two slider bars.

**Slider bar** (`.vertical-slider`)
- 47 px wide on `--color-raised` with `--radius-md`.
- A 40 × 9 `--color-line` thumb.
- While dragged, a **callout** (`.slider-callout`) shows the exact value. It has the bottom-bar look, with
  the design's arrow pointing at the bar.

**Menu** (`.menu`): every pop-up panel, whether it opens from the top bar or the rail.
- `--color-surface`, a 1 px `--color-border` outline, `--radius-sm` and `--shadow-menu`.
- 20 px padding inside the edge.
- A `--text-title` title in a header row, with an optional header button on the right.
- 291 px wide on the right, narrower on a small screen.
- The projects page's settings and ⋮ menus share the look (`.projects-settings`, `.project-menu`).

**Card** (`.layer-row`, `.canvas-row`, `.version-row`, `.brush-card`): a list item inside a menu.
- `--color-raised` with `--radius-md`, 8 px apart.
- Title `--text-body` in `--color-text`; meta line `--text-small` in `--color-text-secondary`.
- Selected: `--color-selected`. Its controls open below the title.

**Text button** (`.panel button`, and the card, bar and dialog buttons)
- At least `--button-height`, 8 × 12 padding, `--radius-sm`.
- `--text-small` in `--color-text-secondary`.
- On a surface it is `--color-raised`. Inside a card it is `--color-surface`, so it stands out from the card.
- Pressed or on: `--color-accent` with `--color-text`. Pressed inside a card: `--color-ink`.
- Destructive: the first tap arms it (the label says what will happen, e.g. "Delete for good") and turns it
  `--color-danger`; the second tap acts.
- Two side by side split the width (a 2-column grid, 6 px gap).
- Labels are short verbs or nouns without a trailing "…", even when the button opens a file picker or asks
  again.

**List-menu item** (`.project-menu button`): a transparent full-width row, `--touch-target` tall,
`--text-body`. Destructive items use `--color-danger-text`.

**Text field and dropdown** (`.menu input`, `.menu select`)
- `--field-height` on `--color-field` with `--radius-sm`.
- `--text-small` in `--color-text`, 8 px inset.
- Dropdowns show `chevron-down.svg` 8 px from the right.

**Checkbox** (`.panel input[type='checkbox']`): a 16 px box with a 1.5 px `--color-text-secondary` outline
and `--radius-sm`. When checked it shows `check.svg` (`check-active.svg` on a selected card).

**Fill slider** (`.fill-slider`)
- An 8 px track on `--color-field` with a 1 px `--color-line` outline, filled with `--color-accent` up to a
  16 px accent thumb.
- Used for layer opacity and brush settings.

**Bottom bar** (`.block-transform-bar`, `.arrow-bar`, `.last-used-bar`, `.arrow-picker-hint`)
- Centred 24 px above the bottom edge.
- `--color-surface` with `--radius-md`, 8 px padding and gap.
- `--text-body` in `--color-text`. Text segments get 8 px side padding.
- A 1 × 31.5 px `--color-line` divider (`.block-transform-divider`) separates groups.
- Buttons inside are text buttons on `--color-raised`.

**Dialog** (`.rename-dialog`): the menu look, 291 px wide, centred over a `--color-scrim` backdrop. A
`--text-title` title, then fields, then two text buttons side by side.

**Badge** (`.dependents-badge`): a `--color-accent` pill holding `--text-small` in `--color-text`.

**Message** (`.banner`): a `--color-surface` box at the bottom centre, with `--text-body` in
`--color-warning`. Its buttons are text buttons. It moves above a bottom bar when one is showing.

**Canvas name** (`.canvas-label`): `--text-small` in `--color-text-faint`. The selected canvas's name is
`--color-text` at weight 600.

**Project card** (`.project-card`)
- 219 × 308 with a 2 px `--color-line` outline and `--radius-lg`.
- An info bar on `--color-raised` holding the name (`--text-large` medium) and the meta line
  (`--text-small` medium).
