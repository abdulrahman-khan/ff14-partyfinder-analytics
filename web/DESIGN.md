# Party Finder Stats — web design theme

Theme spec for `web/` (React Router 8 + Tailwind v4). The look is "Eorzean Night": the dark analytics
palette from `services/dashboard/STYLING.md` (Streamlit era), re-tuned as Tailwind v4 `@theme` tokens.
**`web/app/app.css` is canonical** — this doc explains it and defines the art and icon language around it.
The separate Streamlit dashboard keeps its own `STYLING.md`; the two coexist and share the lineage.

## Palette

Source of truth: the `@theme` block in `web/app/app.css`.

| Token | Hex | Role |
|---|---|---|
| `page` | `#0b0f14` | App background — the night sky |
| `card` | `#141a23` | Card / panel surface |
| `raised` | `#202937` | Hover, pressed tabs, raised elements |
| `line` | `#2a3644` | Borders, dividers, scrollbars |
| `ink` | `#e8edf4` | Primary text |
| `soft` | `#9aa6b8` | Secondary text, notes |
| `gold` | `#d4a843` | The accent: focus rings, active nav, primary series, heatmap |
| `good` | `#3fbf6b` | Positive deltas |
| `bad` | `#f0787a` | Negative deltas |
| `c1`–`c4` | `#338ced` `#e76624` `#00a888` `#d28e05` | Categorical series; content types |
| `tank` `healer` `dps` | `#3987e5` `#199e70` `#e66767` | Role colors — semantic only |

Lineage and retuning, so old assets don't confuse:

- Unchanged from STYLING.md: `page`, `line`, `ink`, `gold`.
- `card` + `raised` split the old single "panel" (`#151B24`/`#1C2533`) into two elevations.
- `soft` (`#9aa6b8`) replaces the old muted `#8B95A8` for AA contrast on `card`.
- `good`/`bad` are desaturated from `#4ADE80`/`#F87171` so deltas sit beside `c1`–`c4` without shouting.
- Role colors are darkened from the Streamlit primaries (`#5BA4E6`/`#4ADE80`/`#F87171`) so they read as
  data categories, not status lights.
- The heatmap ramp is **single-hue gold** (`color-mix(in oklab, var(--color-gold) X%, var(--color-card))`),
  replacing the Streamlit viridis ramp. More heat = more gold. Unknown cells use `page`.

Rules:

- Never pure black or pure white. Darkest is `page`, lightest is `ink`.
- Gold is scarce: focus, active states, the primary chart series, the heatmap. If everything is gold, nothing is.
- Content-type colors come from `c1`–`c4` via `CONTENT` in `app/lib/filters.ts`
  (ultimate=`c1`, savage=`c2`, extreme=`c3`, unreal=`c4`, other=`#6b7688`). Never re-pick per chart.
- Role colors only ever encode tank/healer/DPS (`ROLE_COLOR` in `routes/dashboard.tsx`).

## Typography

- **Inter Variable** (`@fontsource-variable/inter`), `--font-sans`. No display faces; hierarchy is weight
  and color, not font family.
- `body` sets `font-variant-numeric: tabular-nums` — numbers align in tables, KPIs, and axes. Keep it.
- Headings and KPI values: `font-semibold`. KPI values are `text-2xl sm:text-3xl`.
- Notes and secondary labels: `text-sm text-soft`. Body prose on About: `text-soft leading-relaxed`.
- Links inside prose: `text-ink underline underline-offset-4` (see `routes/about.tsx`).

## Surfaces and interaction

- Card = `rounded-xl bg-card p-4 sm:p-5` (`components/Card.tsx`). Page = bare `page` background.
- Segmented tabs: `bg-page rounded-lg p-0.5` track, pressed option = `aria-pressed:bg-raised text-ink`.
- Active nav: `underline decoration-gold decoration-2 underline-offset-8` (root.tsx).
- Focus: `:focus-visible` = 2px `gold` outline, offset 2 (`-2` inside recharts surfaces). Never remove it.
- `Change` component: `good`/`bad` text with `+`/`−` sign; `lowerIsBetter` flips the judgment.
- Sparklines: gold stroke, `opacity 0.12` gold area fill (`components/Card.tsx`).

## Chart color language (recharts)

- Primary / single series: `gold`.
- Multi-series categoricals: `c1`, `c2`, `c3`, `c4` in order; a fifth series uses `#6b7688`.
- Roles within a chart: `tank`/`healer`/`dps` tokens.
- Axes, gridlines, tick text: `line` and `soft`; tooltip surface `raised` with `line` border.
- Heatmap: gold intensity ramp as above; cell edges `ink` at low opacity for the "filled" outline treatment.

## Motif language

Three motifs carry the FFXIV flavor. They are accents on a data app, never decoration for its own sake:

1. **Aether crystal** — a faceted teal-blue prism with an inner glow. The identity motif: favicon,
   loading spinner, hero art, empty states. A crystal "holds" data, like aether holds aetheric current.
2. **Gold filigree** — thin line flourishes in `gold`. Section dividers and corner accents on About /
   error pages. Sparse: one per section at most.
3. **Night sky** — sparse star dots on `page`, occasional constellation lines. Background texture for
   hero areas and the OG image; never behind dense tables.

Do not paste FF14 client art (logos, item renders) — the theme references Eorzean Night through color,
motif, and naming, not extracted assets.

## Iconography — two families

**UI glyphs: hand-authored SVG** in `web/public/icons/`.

- 24×24 viewBox, 1.75px stroke, round caps/joins, geometric.
- Colors are baked in — an `<img>` never sees page CSS, so `currentColor` would render black.
  Generic glyphs bake `ink` `#e8edf4`; semantic glyphs bake their token hex (`tank`/`healer`/`dps`,
  `c1`–`c4`, `good` on the filled tick, `gold` on the flash bolt, `soft` on expired/none). To recolor,
  inline the SVG into JSX and swap the stroke for `currentColor` or a `var(--color-*)`.
- Naming: `<group>-<name>.svg` — `role-tank.svg`, `content-savage.svg`, `intent-practice.svg`,
  `outcome-filled.svg`, `pipeline-scrape.svg`.
- The spinner (`icons/spinner.svg`) is themed and animation-ready: crystal core + gold orbit arc.

**Atmosphere art: Canva-generated raster** in `web/public/art/` (plus two hand-drawn SVG stand-ins).

- Dark painted backgrounds (`page`-family navy) — they sit on `page`/`card` directly, no alpha needed.
- The Canva account is Free: `generate_image` yields 200×200 opaque PNGs, `remove_background` and
  `upscale_image` are Pro-gated, and the monthly AI credit quota ran out mid-batch — so rasters ship
  at native 200×200, transparency lives in the SVG glyphs, and `empty-scraping.svg` / `not-found.svg`
  are hand-drawn stand-ins until credits reset (swap in Canva versions when they do).
- Naming: `<purpose>.png` (Canva) or `<purpose>.svg` (hand-drawn stand-in) — `crystal-hero.png`,
  `empty-no-data.png`, `empty-scraping.svg`, `not-found.svg`, `nebula.png`, `og-image.png`.

## Loading animation

Primary loader is code-native, not a GIF: `icons/spinner.svg` — crystal core, gold orbit arc. The
animation lives inside the SVG (embedded `@keyframes` + `prefers-reduced-motion`), so a bare
`<img src="/icons/spinner.svg">` spins with no extra CSS. If the arc is ever inlined into JSX
instead, drive it from the app's CSS:

```css
@keyframes spin { to { transform: rotate(360deg); } }
.spinner-arc { transform-origin: 12px 12px; animation: spin 0.9s linear infinite; }
@media (prefers-reduced-motion: reduce) { .spinner-arc { animation: none; } }
```

Gold arc = progress, crystal core = aether. A Canva MP4 loader was skipped: video generation spends
the same monthly AI credits, which are already exhausted.

## Asset manifest

Everything below ships under `web/public/` (served at site root). Purpose + source + size:

```
public/
├── favicon.svg                    crystal motif, 16-grid        [SVG, hand]
├── icons/
│   ├── spinner.svg                loader, 24-grid                [SVG, hand]
│   ├── role-tank.svg              shield,   tank token           [SVG, hand]
│   ├── role-healer.svg            cross,    healer token         [SVG, hand]
│   ├── role-dps.svg               sword,    dps token            [SVG, hand]
│   ├── content-ultimate.svg       emblem,   c1                   [SVG, hand]
│   ├── content-savage.svg         emblem,   c2                   [SVG, hand]
│   ├── content-extreme.svg        emblem,   c3                   [SVG, hand]
│   ├── content-unreal.svg         emblem,   c4                   [SVG, hand]
│   ├── intent-practice.svg        repeat/target glyph            [SVG, hand]
│   ├── intent-cleared.svg         seal/check glyph               [SVG, hand]
│   ├── intent-none.svg            dash glyph                     [SVG, hand]
│   ├── outcome-filled.svg         check glyph, good-green tick   [SVG, hand]
│   ├── outcome-expired.svg        hourglass glyph                [SVG, hand]
│   ├── outcome-flash.svg          bolt glyph, gold               [SVG, hand]
│   ├── outcome-live.svg           broadcast glyph                [SVG, hand]
│   ├── outcome-multiparty.svg     venn glyph                     [SVG, hand]
│   ├── pipeline-scrape.svg        net/crawl glyph                [SVG, hand]
│   ├── pipeline-store.svg         jar/box glyph                  [SVG, hand]
│   ├── pipeline-load.svg          funnel glyph                   [SVG, hand]
│   ├── pipeline-clean.svg         filter glyph                   [SVG, hand]
│   ├── pipeline-model.svg         nodes glyph                    [SVG, hand]
│   └── pipeline-serve.svg         window glyph                   [SVG, hand]
├── decor/
│   ├── filigree-divider.svg       gold rule, ~600×24             [SVG, hand]
│   └── starfield.svg              night-sky texture tile         [SVG, hand]
└── art/                           atmosphere scenes              [mixed]
    ├── crystal-hero.png           aether crystal, About header   200×200 [Canva]
    ├── empty-no-data.png          quiet empty board              200×200 [Canva]
    ├── empty-scraping.svg         crystal in a scan ring         400×400 [hand; Canva credit-blocked]
    ├── not-found.svg              bench + lantern, 404 art       400×400 [hand; Canva credit-blocked]
    ├── nebula.png                 night-sky texture              200×200 [Canva]
    └── og-image.png               share card                     617×324 [Canva design is natively
                                                                       1200×630; free-plan page
                                                                       thumbnail caps at 617×324]
```

## Canva production notes

How the `art/` files are made, for regeneration:

- Server: `canva` in `~/.omp/agent/mcp.json` → `https://mcp.canva.com/mcp` (streamable HTTP, OAuth;
  this endpoint supports dynamic client registration). The docs' other endpoint
  `https://api.canva.com/connect/v1/mcp` needs a Developer Portal client ID/secret instead.
  If it shows disconnected with a stale-URL 401, the session cached an old config —
  `o2ctl mcp mount canva --url https://mcp.canva.com/mcp` under a fresh name bridges it.
- Canva folder: **ff14-pf web assets**, id `FAHegzlTQXo`.
- Tool chain: `generate_image` (10 req/min, 200×200 **opaque** PNG; prompt the dark background you
  want) → `get_generate_image_job` until SUCCESS. The harness temp auto-save is flaky — if no
  "Image saved:" line appears, get the file from `list_folder_items --folder-id FAHegzlTQXo`
  instead: each image's `thumbnail.url` is a clean 200×200 PNG, no watermark. Jobs commonly take
  1–3 minutes; poll patiently — the job finishes even if a poll window gives up.
- Wide formats (OG): `create_design` (async; poll `get_create_design_async_job`) → `get_design_pages`
  for the page thumbnail URL. The design is natively 1200×630 but the free thumbnail caps at
  617×324 and the media-URL size swap breaks the signature.
- Free-plan gates hit: `remove_background` and `upscale_image` (both Pro), plus a monthly AI credit
  quota (~5 images) that blocks further `generate_image` calls until it resets. Plan prompts:
  "flat vector / painterly illustration", exact palette hexes, "dark navy background (#0b0f14)",
  "no text, no watermark" (text renders poorly; set type in the app instead).
- Generated media and designs are filed in the Canva folder via `move_item_to_folder`; all six
  items from this batch are already moved there.