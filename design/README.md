# Instrument — Strata UI/UX design module

A standalone, text-free control surface for designing Strata's interface. Nothing in the app imports it; it is a pure addition for exploring the UI language before wiring it to the synth.

Open it with `npm run dev` and visit **`/design/instrument.html`**.

## What it contains

- **Main knob** — the anchor. Press and hold to spawn a future knob (hold sweep, then the fan opens).
- **Future knob** — drag it. Angle selects a value, distance sets strength. Crossing the gate takes a dimension and tunes it.
- **Fan HUD** — dashed rim while choosing, graduations and strength ruler while tuning, marker at the current value.
- **State strip** — the main knob and future knob states from the design exploration, with no labels.
- **Sound** — every interaction is sonified with the original Spaceship sound engine. Audio starts on the first pointer or key press.

No visible text is used anywhere; `aria-label` remains for accessibility.

## Controls

| Action                      | Result                                         |
| --------------------------- | ---------------------------------------------- |
| Hold the main knob (~0.5 s) | Spawn a future knob and open the fan           |
| Drag the future knob        | Choose a dimension, then tune angle + strength |
| Release                     | Hand off, realize, settle                      |
| `Space`                     | Open / close the fan                           |
| Double click                | Remove the future knob                         |

## Design tabs

The complete design exploration is vendored, page for page, under `vendor/spaceship/extra/`. Open `vendor/spaceship/extra/style-1.html` and use its top nav; every tab links to the others.

| Group   | Tabs                                                 |
| ------- | ---------------------------------------------------- |
| style   | `instrument`, `signal`, `telemetry`, `merged`        |
| sound   | `soundboard`                                         |
| knob    | `buffer states`                                      |
| rail    | `histogram`, `profile`, `meters`                     |
| pointer | `crosshair`, `ring`, `field`, `steering`, `combined` |
| tray    | `modules`, `tmux`, `gauges`                          |

These are the original artifacts, text included, because their type and labels are part of what each variant proposes. `instrument.html` at the module root is the text-free extraction for Strata's controls.

Every page except the soundboard loads `sounds.ts`, a shared bridge that attaches the original Spaceship UI sounds to every knob, button, box, stage, and input on that page. The soundboard runs its own audio for auditioning the full sound set. The style variants also carry the fixes from the instrument work: the empty-menu NaN guard, the always-visible fan HUD, and the taller snapshot stages.

## Provenance

The fan geometry and the sound design are **not re-creations**. They are copied verbatim from [chuanqisun/spaceship](https://github.com/chuanqisun/spaceship), MIT licensed, in `vendor/spaceship/`:

- `src/text/future-hud.ts` — fan arcs, rims, graduations, ruler, marker
- `src/text/links.ts`, `dimension.ts`, `attention.ts`, `src/point.ts` — supporting geometry and types
- `src/text/sound/engine.ts`, `sounds.ts` — the exact Web Audio synth and event sounds

Only import paths in this page's own script differ. The original license is kept at `vendor/spaceship/LICENSE`.

The pages under `vendor/spaceship/extra/` are copied from the same repository's `extra/` directory; only the font URL was changed to the self-hosted copy in this module.

The typeface is JetBrains Mono (SIL OFL), self-hosted at `fonts/jetbrains-mono-latin-wght-normal.woff2` via `@fontsource-variable/jetbrains-mono`.

## Next

This module is deliberately not connected to Strata's audio graph. The next step is mapping its controls onto the drone's parameters (filter cutoff/resonance, partial levels, effects) while keeping the text-free control language.
