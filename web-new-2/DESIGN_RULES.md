# Design rules

Read this file before changing any UI in `web-new-2`. Every line is a decision. These rules supersede conflicting styling details in `DESIGN.md` and `DESIGN.reference.md`. Check each change against the **Never** list, and check screenshots at 390px and 1440px in light mode.

## Never

- Gradients, glows, blur, glass, or decorative background patterns.
- Literal hex colors outside the token blocks in `src/index.css`. A raw hex in a component is a tell and breaks the token set.
- All caps, eyebrow labels, or Title Case headings. Use sentence case. Product names and API values keep their spelling (`API Documentation`, `DBDesign`, `GET`, `POST`).
- Font weights other than `font-normal` (400) and `font-medium` (500). No `semibold` or `bold`.
- Font sizes outside the type scale below.
- Icons inside rounded boxes, circles, or pills. An icon sits on the surface or inside a functional control: a button, a password toggle, a copy button.
- An icon next to a text label when the label is enough. Exception: navigation in the sidebar, where the icon is the only label in the collapsed rail.
- Nested cards. A card never contains another card or a bordered box that repeats it.
- Decorative pills. Badges mark only HTTP methods, HTTP status codes, workspace roles, counts, and real states (`New`, `Deprecated`, `Soon`, `You`).
- The primary (cobalt) color on anything that is not an active/selected item, a primary CTA, a link, or an @mention. Color that carries meaning comes from the tones below, never from `primary`. Skeletons and hover fills are neutral.
- A tone used for decoration. Every tone stands for a value (a status, a priority, an issue type, a role, a person). Surfaces, cards and page chrome stay neutral.
- Colored or left bars that mark an item (`border-l-2`, pseudo-element bars). Selection is a background tint (`bg-selected`) and nothing else.
- Numbered list styling (01, 02), green check marks in circles as status, avatar stacks, avatars that fan out on hover, letter-in-a-square logos. The brand mark is the three-stroke `ProductMark`.
- Shadows on anything that does not float. Cards use a border.
- Motion over 300ms, bounce or spring easing, staggered entrances, looping animation (skeletons are static), and animation on first paint.
- Marketing or filler copy: "Seamlessly", "Unlock", "Supercharge", "Effortless", "… together", "… starts here", "all caught up". A subtitle that restates its heading is removed.
- Developer or repo names in product UI, such as `web-new-2`.
- A whole view swapped for one loading block while its data loads (`if (query.isPending) return <LoadingView />` at the top of a view). The page chrome disappears and the layout jumps when the data lands.

## Always

Color tokens. Components use these names only.

- `background`: page canvas. `#F5F7FB` light, `#0F141F` dark.
- `card`, `popover`: white light, `#171E2E` dark.
- `foreground`: ink, `#1E293B` light. `muted-foreground`: secondary text, `#64748B` light.
- `border`: `#E2E8F0` light. `input`: `#CBD5E1` light.
- `primary`: cobalt accent (`#2563EB` light, `#3B82F6` dark) for primary CTAs and active brand controls.
- `accent`: neutral-cool hover fill, `#E8EEF7` light.
- `selected` and `selected-foreground`: pale cobalt tint (`#EFF6FF`) and `#1D4ED8` text, used on selected items and active sidebar items (`--sidebar-accent`).
- `ring`: focus ring only, `#2563EB` light.
- `info`: sky-blue (`#0284C7`) for `POST` method labels and informational badges.
- `success`, `warning`, `destructive`: semantic status meaning (`#15803D`, `#B45309`, `#DC2626`).
- `tone-*` and `tone-*-soft`: categorical colors for values, one text or icon color and one soft tint per hue: slate, blue, sky, indigo, violet, pink, red, orange, amber, green, teal. Use them through `src/components/ui/tone.ts`, which maps each value to its tone, so a status or a role has the same color everywhere:
  - Status: to do and draft slate, in design sky, ready teal, in progress blue, in review and in QA violet, done green.
  - Priority: urgent red, high orange, medium amber, low slate.
  - Issue type: epic violet, story green, task blue, bug red, sub-task slate. Epic code chips use violet.
  - Role: backend indigo, frontend sky, mobile teal, QA amber, UI/UX pink.
  - People: a stable tone per member for avatars.
  Icons take the tone's text color. Badges and chips take the soft tint with the tone's text color (`toneChip`), never a solid fill.
- Dark mode is a second set of the same names under `.dark .workspace-content`. The app has no dark-mode switch today, so the dark set is verified by applying `.dark` to `<html>`.

Type scale. One family (system sans). Five sizes, two weights.

Each size has one line-height. Write it with the size (`text-sm/5`) or rely on the default; do not add `leading-*` overrides in views.

| Token | Size / line-height | Weight | Use |
| --- | --- | --- | --- |
| `text-2xl/8` | 24px / 32px | 500 | Page title, metric values |
| `text-lg/7` | 18px / 28px | 500 | Dialog and empty-state titles, issue title in its popup |
| `text-base/6` | 16px / 24px | 400 / 500 | Auth copy, card titles, mobile input text |
| `text-sm/5` | 14px / 20px | 400 / 500 | Default UI text, buttons, table cells, labels |
| `text-sm/6` | 14px / 24px | 400 | Paragraphs: issue description, comments |
| `text-xs/4` | 12px / 16px | 400 / 500 | Secondary text, dates, method and status labels |

Radius.

- 6px (`rounded-md`): buttons, inputs, selects, toolbar controls.
- 8px (`rounded-lg`): cards, dialogs, popovers, notification and banner panels.
- Full (`rounded-full`): badges, count dots, and member avatars (initials in a neutral circle, used in discussions). Avatars never stack or fan out.
- Shadcn primitives keep 4px on menu rows and 2px on close and tooltip marks. Do not add other radii.

Tables. Use `DataTable` and `DataCellText` from `components/ui/data-table.tsx`. Header text is 14px medium with a rule under it, rows are separated by a 1px rule, and there is no zebra or hover fill. Two-line cells (name and detail) use `DataCellText`.

Spacing. Use the 4px scale: `gap-1` to `gap-6`, `p-3`, `p-4`, `p-6`. Side panels and summary cards use 16px padding. Auth cards use 20px on mobile and 24px from `sm`.

Elevation.

- `shadow-lg`: dialogs and sheets.
- `shadow-md`: popovers and selects.
- Cards and rows: `shadow-none` with a 1px border.
- Notification cards in the notification panel: `shadow-xs`, `shadow-sm` on hover, with the 1px border.

Motion, in milliseconds.

- Press (`button:active`): `transform: scale(0.97)`, 150ms.
- Hover, background, and text color: 150ms.
- Chevron rotation: 150ms.
- Sidebar expand and collapse width: 200ms, linear.
- Keyboard focus and keyboard highlight: 0ms. The rule `:focus-visible { transition-duration: 0ms }` applies it. Mouse hover keeps its 150ms glide.
- Dialogs, sheets, popovers, selects, and their overlays: enter 200ms (`duration-200`), exit 150ms (`data-[state=closed]:duration-150`). Opacity, zoom from 95%, or slide from the edge. Provided by `tw-animate-css`, imported in `src/index.css`.
- Tooltips: enter 150ms, exit 100ms.
- No animation runs longer than 300ms. Reduced-motion override stays in `src/index.css`.

Focus. The 3px focus ring at 50% opacity stays. It is a keyboard focus indicator, not a glow.

Layout.

- Verify at 390px and 1440px. No horizontal page scroll at 390px.
- Below `sm`, the breadcrumb hides the product crumb (`API documentation`), the section group crumb (`API`, `Design`, `Account`), and their separators. The workspace crumb and the current section stay.
- Tab lists scroll sideways inside their own box instead of wrapping onto a second row.
- Summary grids: 1 column, then 2 columns from 390px, then 4 columns from `xl`.

Loading. The interface opens first and the data fills in.

- The page chrome renders at once: header, tabs, toolbar, filters, column and table headers, and buttons that do not need the data. Only the regions that show data wait.
- A waiting region shows a static skeleton shaped like its content (table rows, board cards per column, a chart box) at about its final size, so nothing jumps when the data lands.
- The skeleton is for the first load only. During a refetch the current data stays on screen. Switching a filter, project or page keeps the previous result visible until the new one arrives (TanStack `placeholderData: keepPreviousData`).
- No request waits on another when it does not need to. A query whose id is already in the URL starts at once. Likely next clicks may be prefetched on hover or focus.
- Errors and empty results show inside the region they belong to, with the rest of the page still usable.
- The one exception is the signed-in check at the root, which decides between the sign-in screen and the portal.

Build on the existing primitives in `src/components/ui`. Do not start a component from zero when a primitive covers it.
Canvas, diagram, and schedule primitives that need native SVG or positioned elements (such as `src/components/ui/flow-canvas.tsx` and `src/components/ui/timeline.tsx`) live inside `src/components/ui/`, reference CSS color tokens exclusively (never literal hex values), and keep feature code strictly on shadcn/ui primitives.

## Done means

A screen is done when its light and phone-width screenshots pass the **Never** list and the type scale, and its dark screenshot has no broken contrast. The record of each pass is in `unslop-ui-design-report.md`.
