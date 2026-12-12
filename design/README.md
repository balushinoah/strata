# Strata — UI/UX design module

A standalone, text-free extraction of the Spaceship design language for Strata's controls. Nothing in the app imports it; it is a pure addition for settling the interface before wiring it to the synth.

Open it with `npm run dev`:

- **`/design/lab.html`** — every element in one page: style skins, rails, pointers, trays, knob states, sound pads.
- **`/design/instrument.html`** — the single text-free control surface: main knob, future knob, fan, buffer-state strip.

No visible text is used anywhere; `aria-label` remains for accessibility.

## The lab

`lab.html` assembles the stripped elements from every design tab:

- **Style skins** — four live versions of the same control cluster: `instrument` (white only), `signal` (orange while active), `telemetry` (cyan machine marks), `merged` (orange + cyan). Drag inside any skin.
- **Rail variants** — `histogram`, `profile`, and `meters`, animated and responding to the pointer.
- **Pointer variants** — `crosshair`, `ring`, `field`, `steering`, and `combined`, each following the hand over the targets.
- **Tray variants** — `modules`, `tmux`, and `gauges`, with live state and click toggles.
- **Knob states** — the full buffer-state matrix (empty / low / full across rest, hover, generating, holding, dragging).
- **Sound pads** — every Spaceship UI sound plus a drag bed, playable from the grid.

Every element is wired to the same sound engine as the instrument.

## The instrument

`instrument.html` is the foundation control surface:

- **Main knob** — the anchor. Press and hold to spawn a future knob.
- **Future knob** — drag it. Angle selects a value, distance sets strength; crossing the gate takes a dimension and tunes it.
- **Fan HUD** — dashed rim while choosing, graduations and strength ruler while tuning, marker at the current value.
- **State strip** — the main and future knob states, no labels.
- **Sound** — the original Spaceship engine; audio starts on the first pointer or key press.

| Action                      | Result                                         |
| --------------------------- | ---------------------------------------------- |
| Hold the main knob (~0.5 s) | Spawn a future knob and open the fan           |
| Drag the future knob        | Choose a dimension, then tune angle + strength |
| Release                     | Hand off, realize, settle                      |
| `Space`                     | Open / close the fan                           |
| Double click                | Remove the future knob                         |

## Design tabs — source

The complete design exploration is vendored, page for page, under `vendor/spaceship/extra/`. Open `vendor/spaceship/extra/style-1.html` and use its top nav; every tab links to the others.

| Group   | Tabs                                                 |
| ------- | ---------------------------------------------------- |
| style   | `instrument`, `signal`, `telemetry`, `merged`        |
| sound   | `soundboard`                                         |
| knob    | `buffer states`                                      |
| rail    | `histogram`, `profile`, `meters`                     |
| pointer | `crosshair`, `ring`, `field`, `steering`, `combined` |
| tray    | `modules`, `tmux`, `gauges`                          |

These are the original artifacts, text included, because their type and labels are part of what each variant proposes. Every page except the soundboard loads `sounds.ts`, a shared bridge that attaches the original Spaceship UI sounds to its interactive elements. The style variants also carry the fixes from the instrument work: the empty-menu NaN guard, the always-visible fan HUD, and the taller snapshot stages.

## Provenance

The fan geometry and sounds are copied verbatim from [chuanqisun/spaceship](https://github.com/chuanqisun/spaceship), MIT licensed:

- `vendor/spaceship/src/text/future-hud.ts` and supporting geometry
- `vendor/spaceship/src/text/sound/engine.ts`, `sounds.ts` — the original Web Audio synth and event sounds
- `vendor/spaceship/extra/` — the design tab pages

The license is kept at `vendor/spaceship/LICENSE`. Only font URLs and the three style fixes differ from upstream.

The typeface is JetBrains Mono (SIL OFL), self-hosted at `fonts/jetbrains-mono-latin-wght-normal.woff2`.
