import { hudNodesOf, STRENGTH_RANGE_PX, SWING_RADIANS, GRADUATIONS, RULER_STEPS } from "./vendor/spaceship/src/text/future-hud.ts"
import { optionIndexAt } from "./vendor/spaceship/src/text/dimension.ts"
import { startSound, isSoundOn, setSoundOn } from "./vendor/spaceship/src/text/sound/engine.ts"
import { sounds } from "./vendor/spaceship/src/text/sound/sounds.ts"

const stage = document.querySelector("#stage")
const hud = document.querySelector("#future-hud")
const main = document.querySelector("#main")
const future = document.querySelector("#future")
const cells = [...document.querySelectorAll(".cell .knob")]

const MENU_GATE_PX = 96
const menu = [
  { name: "", kind: "scale", low: "", high: "" },
  { name: "", kind: "choice", options: ["", "", ""] },
  { name: "", kind: "scale", low: "", high: "" },
  { name: "", kind: "choice", options: ["", "", ""] },
  { name: "", kind: "scale", low: "", high: "" },
]

const state = {
  phase: "idle",
  swing: 0,
  distance: 40,
  candidate: undefined,
  dimension: undefined,
  menu: undefined,
  realized: undefined,
  dragging: false,
}

let center = { x: 0, y: 0 }
let mainR = 8
let futR = 7
let minD = 15
let loadingTimer = 0
let loadingSound
let holdTimer = 0
let holdSweepTimer = 0
let holdSound
let realizeTimer = 0
let bed
let lastGraduation = -1
let lastSector = -1
let lastRuler = -1

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const clamp01 = (v) => clamp(v, 0, 1)
const place = (el, p) => (el.style.translate = `${p.x - el.offsetWidth / 2}px ${p.y - el.offsetHeight / 2}px`)
const capture = (el, event) => {
  try {
    el.setPointerCapture(event.pointerId)
  } catch {}
}
const onFan = (swing, r) => ({
  x: center.x + Math.sin(swing) * r,
  y: center.y + Math.cos(swing) * r,
})
const positionOf = () => clamp01((state.swing + SWING_RADIANS) / (2 * SWING_RADIANS))
const strengthOf = () => clamp01((state.distance - minD) / STRENGTH_RANGE_PX)
const gate = () => (document.body.classList.contains("embed") ? 190 : MENU_GATE_PX)
const rimRadius = () => minD + (state.phase === "choosing" ? gate() : STRENGTH_RANGE_PX)

function measure() {
  mainR = main.offsetWidth / 2
  futR = parseFloat(getComputedStyle(future).width) / 2 || 7
  minD = mainR + futR
  center = { x: stage.clientWidth / 2, y: stage.clientHeight * 0.44 }
  place(main, center)
}

function view() {
  if (state.phase === "choosing")
    return {
      phase: "choosing",
      names: state.menu ? menu.map(() => "") : [],
      candidate: state.candidate,
    }
  return { phase: "tuning", dimension: state.dimension, swing: state.swing }
}

function draw() {
  hud.replaceChildren()
  if (state.phase === "idle") {
    future.hidden = true
    return
  }
  future.hidden = false
  const linkA = onFan(state.swing, mainR)
  const linkB = onFan(state.swing, Math.max(mainR, state.distance - futR))
  const link = document.createElementNS("http://www.w3.org/2000/svg", "path")
  link.setAttribute("d", `M${linkA.x},${linkA.y}L${linkB.x},${linkB.y}`)
  link.setAttribute("fill", "none")
  link.setAttribute("stroke", "rgba(255,255,255,.64)")
  link.setAttribute("stroke-width", "1")
  if (state.phase === "choosing") link.setAttribute("stroke-dasharray", "3 3")
  hud.append(link)
  if (state.phase !== "waiting" && state.phase !== "done") {
    const radius = rimRadius()
    const nodes = hudNodesOf({
      center,
      rimRadius: radius,
      axis: 0,
      view: view(),
      readout: [],
      knob: { swing: state.swing, distance: state.distance, radius: futR },
    })
    for (const node of nodes) {
      if (node.tagName === "text" || node.dataset.role === "backdrop" || node.tagName === "rect") continue
      hud.append(node)
    }
  }
  future.toggleAttribute("data-tuned", state.phase !== "choosing")
  future.classList.toggle("is-loading", state.phase === "choosing" && !state.menu)
  future.toggleAttribute("data-tracking", state.realized !== undefined)
  future.style.setProperty("--fill", String(state.realized ?? (state.phase === "choosing" ? (state.menu ? 1 : 0.2) : strengthOf())))
  place(future, onFan(state.swing, state.distance))
}

function open() {
  state.phase = "choosing"
  state.menu = undefined
  state.candidate = undefined
  state.dimension = undefined
  state.swing = 0
  state.distance = minD + 44
  state.realized = undefined
  draw()
  sounds.spawn(center.x)
  loadingSound = sounds.menuLoading(center.x)
  clearTimeout(loadingTimer)
  loadingTimer = setTimeout(() => {
    state.menu = menu
    loadingSound?.stop()
    loadingSound = undefined
    sounds.menuReady(center.x)
    draw()
  }, 700)
}

function close() {
  clearTimeout(loadingTimer)
  clearTimeout(realizeTimer)
  loadingSound?.stop()
  holdSound?.stop()
  bed?.stop()
  bed = undefined
  state.phase = "idle"
  state.menu = undefined
  state.dimension = undefined
  state.candidate = undefined
  state.realized = undefined
  sounds.remove(center.x)
  draw()
}

function startDial() {
  if (state.phase !== "tuning") return
  bed?.stop()
  bed = sounds.bed(positionOf(), strengthOf(), center.x)
}

function realize() {
  state.phase = "waiting"
  future.classList.remove("is-loading", "is-realizing")
  sounds.handOff(center.x)
  clearTimeout(realizeTimer)
  realizeTimer = setTimeout(() => {
    const confidence = 0.35 + Math.random() * 0.6
    state.phase = "done"
    state.realized = confidence
    sounds.realized(confidence, center.x)
    draw()
  }, 420)
}

function tune() {
  const position = positionOf()
  const strength = strengthOf()
  if (state.dimension.kind === "scale") {
    const step = Math.round(position * GRADUATIONS)
    if (step !== lastGraduation) {
      lastGraduation = step
      sounds.graduation(step / GRADUATIONS, step % 10 === 0, center.x)
    }
  } else {
    const sector = optionIndexAt(state.dimension.options.length, position)
    if (sector !== lastSector) {
      lastSector = sector
      sounds.sector(sector, center.x)
    }
  }
  const ruler = Math.floor(strength * RULER_STEPS)
  if (ruler !== lastRuler) {
    lastRuler = ruler
    sounds.ruler(ruler, RULER_STEPS, center.x)
  }
  bed?.move(position, strength, 0, center.x)
  draw()
}

function pointOf(event) {
  const rect = stage.getBoundingClientRect()
  const dx = event.clientX - rect.left - center.x
  const dy = event.clientY - rect.top - center.y
  return {
    dx,
    dy,
    distance: Math.hypot(dx, dy),
    swing: clamp(Math.atan2(dx, dy), -SWING_RADIANS, SWING_RADIANS),
  }
}

main.addEventListener("pointerenter", () => sounds.knobHover(center.x))
main.addEventListener("pointerdown", (e) => {
  capture(main, e)
  sounds.knobGrab(center.x)
  clearTimeout(holdTimer)
  clearTimeout(holdSweepTimer)
  holdSweepTimer = setTimeout(() => {
    holdSound = sounds.holdSweep(center.x, 0.34)
  }, 140)
  holdTimer = setTimeout(() => {
    if (state.phase === "idle") open()
  }, 480)
})
main.addEventListener("pointerup", () => {
  clearTimeout(holdTimer)
  clearTimeout(holdSweepTimer)
  holdSound?.stop()
  holdSound = undefined
  sounds.knobRelease(center.x)
})

future.addEventListener("pointerenter", () => sounds.knobHover(onFan(state.swing, state.distance).x))
future.addEventListener("pointerdown", (e) => {
  capture(future, e)
  state.dragging = true
  if (state.phase === "waiting" || state.phase === "done") {
    state.phase = "tuning"
    state.realized = undefined
  }
  future.classList.add("is-drag")
  sounds.knobGrab(onFan(state.swing, state.distance).x)
  lastGraduation = lastSector = lastRuler = -1
  if (state.phase === "tuning") startDial()
})
future.addEventListener("pointermove", (e) => {
  if (!state.dragging) return
  const { distance, swing } = pointOf(e)
  state.distance = clamp(distance, minD, minD + STRENGTH_RANGE_PX)
  state.swing = swing
  if (state.phase === "choosing" && state.menu) {
    const position = positionOf()
    const candidate = optionIndexAt(menu.length, position)
    if (candidate !== state.candidate) {
      state.candidate = candidate
      sounds.candidate(candidate, center.x)
    }
    if (state.distance >= minD + gate()) {
      state.dimension = menu[candidate]
      state.phase = "tuning"
      state.candidate = undefined
      sounds.take(center.x)
      startDial()
    }
  } else if (state.phase === "tuning") {
    tune()
  }
  draw()
})
future.addEventListener("pointerup", () => {
  if (!state.dragging) return
  state.dragging = false
  future.classList.remove("is-drag")
  bed?.stop()
  bed = undefined
  sounds.knobRelease(center.x)
  if (state.phase === "tuning") realize()
})
future.addEventListener("lostpointercapture", () => {
  if (!state.dragging) return
  state.dragging = false
  bed?.stop()
  bed = undefined
})

stage.addEventListener("dblclick", () => close())
addEventListener("keydown", (e) => {
  if (e.code !== "Space") return
  e.preventDefault()
  if (state.phase === "idle") open()
  else close()
})

for (const knob of cells) {
  knob.addEventListener("pointerenter", () => {
    const rect = knob.getBoundingClientRect()
    sounds.knobHover(rect.left + rect.width / 2)
  })
  knob.addEventListener("pointerdown", () => {
    const rect = knob.getBoundingClientRect()
    sounds.knobGrab(rect.left + rect.width / 2)
  })
  knob.addEventListener("pointerup", () => {
    const rect = knob.getBoundingClientRect()
    sounds.knobRelease(rect.left + rect.width / 2)
  })
  if (knob.classList.contains("future") && !knob.hasAttribute("data-tuned")) {
    knob.addEventListener("pointerenter", () => sounds.spawn(knob.getBoundingClientRect().left))
  }
}

if (new URLSearchParams(location.search).has("embed")) document.body.classList.add("embed")

startSound()
addEventListener(
  "pointerdown",
  () => {
    if (!isSoundOn()) setSoundOn(true)
  },
  { capture: true, once: true },
)

new ResizeObserver(() => {
  measure()
  draw()
}).observe(stage)
measure()
state.phase = "choosing"
state.menu = menu
state.swing = 0.16
state.distance = minD + 44
draw()
