import { isSoundOn, setSoundOn, startSound } from "../src/text/sound/engine.ts"
import { sounds } from "../src/text/sound/sounds.ts"

const HOVER_GAP_MS = 50
const INTERACTIVE = "button, .knob, [data-box], [data-tuned], input, select, .stage"

startSound()
addEventListener(
  "pointerdown",
  () => {
    if (!isSoundOn()) setSoundOn(true)
  },
  { capture: true, once: true },
)

let hovered: Element | null = null
let lastHoverAt = 0

addEventListener(
  "pointerover",
  (event) => {
    const target = (event.target as Element | null)?.closest(INTERACTIVE)
    if (!target || target === hovered) return
    hovered = target
    const now = performance.now()
    if (now - lastHoverAt < HOVER_GAP_MS) return
    lastHoverAt = now
    const x = (event as PointerEvent).clientX
    if (target.matches(".knob.future")) sounds.spawn(x)
    else if (target.matches("[data-box]")) sounds.boxHover(x)
    else sounds.knobHover(x)
  },
  true,
)

addEventListener(
  "pointerout",
  () => {
    hovered = null
  },
  true,
)

let grabbed: Element | null = null

addEventListener(
  "pointerdown",
  (event) => {
    const target = (event.target as Element | null)?.closest(INTERACTIVE)
    if (!target) return
    grabbed = target
    const x = (event as PointerEvent).clientX
    if (target.matches("[data-box]")) sounds.boxGrab(x)
    else sounds.knobGrab(x)
  },
  true,
)

addEventListener(
  "pointerup",
  (event) => {
    if (!grabbed) return
    const x = (event as PointerEvent).clientX
    if (grabbed.matches("[data-box]")) sounds.boxDrop(x)
    else sounds.knobRelease(x)
    grabbed = null
  },
  true,
)
