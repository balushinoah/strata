import { hudNodesOf, STRENGTH_RANGE_PX, SWING_RADIANS } from "./vendor/spaceship/src/text/future-hud.ts"
import { isSoundOn, setSoundOn, startSound } from "./vendor/spaceship/src/text/sound/engine.ts"
import { sounds } from "./vendor/spaceship/src/text/sound/sounds.ts"

const NS = "http://www.w3.org/2000/svg"
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))
const clamp01 = (value: number) => clamp(value, 0, 1)
const centerOf = (element: Element) => {
  const rect = element.getBoundingClientRect()
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
}

function node(tag: string, attrs: Record<string, string | number> = {}, parent?: Element) {
  const element = document.createElementNS(NS, tag)
  for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, String(value))
  parent?.append(element)
  return element
}

function wedge(center: { x: number; y: number }, radius: number, fraction: number) {
  if (fraction <= 0) return ""
  const start = -Math.PI / 2
  const end = start + clamp01(fraction) * Math.PI * 2
  const from = { x: center.x + Math.sin(start) * radius, y: center.y + Math.cos(start) * radius }
  const to = { x: center.x + Math.sin(end) * radius, y: center.y + Math.cos(end) * radius }
  return `M${center.x},${center.y}L${from.x},${from.y}A${radius},${radius} 0 ${fraction > 0.5 ? 1 : 0} 1 ${to.x},${to.y}Z`
}

startSound()
addEventListener(
  "pointerdown",
  () => {
    if (!isSoundOn()) setSoundOn(true)
  },
  { capture: true, once: true },
)

/* ── style variants ───────────────────────────────────────────────────── */

const skins = [
  { id: "instrument", accent: "#ffffff", machine: false },
  { id: "signal", accent: "#ff5a1f", machine: false },
  { id: "telemetry", accent: "#ffffff", machine: true },
  { id: "merged", accent: "#ff5a1f", machine: true },
]

for (const skin of skins) {
  const panel = document.createElement("div")
  panel.className = "panel skin"
  panel.dataset.skin = skin.id
  panel.style.setProperty("--hot", skin.accent)
  document.querySelector("#skins")!.append(panel)

  const svg = node("svg", { class: "fan", viewBox: "0 0 240 230" }, panel)
  const rail = document.createElement("div")
  rail.className = "rail"
  rail.innerHTML = "<i data-lit></i><i data-lit></i><i></i><i></i><i data-machine></i><i></i>"
  panel.append(rail)

  const tray = document.createElement("div")
  tray.className = "tray"
  tray.innerHTML = "<b data-live></b><b></b><b></b><b data-machine></b>"
  panel.append(tray)

  const center = { x: 120, y: 78 }
  const state = { swing: 0.22, distance: 56 }
  const minD = 15
  const range = 72
  const draw = () => {
    svg.replaceChildren()
    const strength = clamp01((state.distance - minD) / range)
    const nodes = hudNodesOf({
      center,
      rimRadius: minD + range,
      axis: 0,
      view: { phase: "tuning", dimension: { name: "", kind: "scale", low: "", high: "" }, swing: state.swing },
      readout: [],
      knob: { swing: state.swing, distance: state.distance, radius: 7 },
    })
    for (const item of nodes) {
      if (item.tagName === "text" || item.tagName === "rect" || item.dataset.role === "backdrop") continue
      svg.append(item)
    }
    const future = { x: center.x + Math.sin(state.swing) * state.distance, y: center.y + Math.cos(state.swing) * state.distance }
    node("path", { d: wedge(future, 7, strength), fill: skin.accent }, svg)
    node("circle", { cx: future.x, cy: future.y, r: 7, fill: "none", stroke: "#fff", "stroke-width": 1 }, svg)
    node("circle", { cx: center.x, cy: center.y, r: 8, fill: "none", stroke: "#fff", "stroke-width": 1 }, svg)
    node("circle", { cx: center.x, cy: center.y, r: 1.2, fill: "#fff" }, svg)

    if (skin.machine) {
      node(
        "path",
        {
          d: `M${center.x - 70},${center.y + 96}A80,80 0 0 1 ${center.x + 70},${center.y + 96}`,
          fill: "none",
          stroke: "var(--cool)",
          "stroke-width": 1,
          "stroke-dasharray": "2 4",
        },
        svg,
      )
      for (let i = 0; i < 3; i++) node("rect", { x: 224 - i * 9, y: 16 + i * 8, width: 8 + i * 6, height: 2, fill: "var(--cool)" }, svg)
      node("circle", { cx: 230, cy: 18, r: 2, fill: "var(--cool)" }, svg)
    }
  }

  draw()

  let dragging = false
  const set = (event: PointerEvent) => {
    const rect = panel.getBoundingClientRect()
    const dx = event.clientX - rect.left - center.x
    const dy = event.clientY - rect.top - center.y
    state.swing = clamp(Math.atan2(dx, dy), -SWING_RADIANS, SWING_RADIANS)
    state.distance = clamp(Math.hypot(dx, dy), minD, minD + range)
    draw()
  }
  panel.addEventListener("pointermove", (event) => {
    if (dragging) set(event)
  })
  panel.addEventListener("pointerdown", (event) => {
    dragging = true
    panel.setPointerCapture(event.pointerId)
    sounds.knobGrab(event.clientX)
    set(event)
  })
  panel.addEventListener("pointerup", (event) => {
    if (!dragging) return
    dragging = false
    sounds.ruler(Math.round(clamp01((state.distance - minD) / range) * 10), 10, event.clientX)
    sounds.knobRelease(event.clientX)
  })
  panel.addEventListener("pointerenter", () => sounds.knobHover(centerOf(panel).x))
}

/* ── rail variants ────────────────────────────────────────────────────── */

const railModes = ["histogram", "profile", "meters"] as const

for (const mode of railModes) {
  const panel = document.createElement("div")
  panel.className = "panel rail-panel"
  document.querySelector("#rails")!.append(panel)
  const svg = node("svg", { viewBox: "0 0 360 260" }, panel)
  const rows = 12
  const values = Array.from({ length: rows }, (_, i) => 0.25 + 0.5 * Math.exp(-((i - 6) ** 2) / 22) + Math.random() * 0.08)
  let focus = 6
  let hotRow = -1

  const render = () => {
    svg.replaceChildren()
    const top = 18
    const step = 18
    const left = 40
    const width = 280

    node("path", { d: `M28,${top - 4}L28,${top + (rows - 1) * step + 4}`, stroke: "var(--ink-5)", fill: "none" }, svg)
    for (let i = 0; i < rows; i++) {
      const major = i % 4 === 0
      node(
        "path",
        { d: `M${major ? 20 : 24},${top + i * step}L28,${top + i * step}`, stroke: major ? "var(--ink)" : "var(--ink-3)", fill: "none" },
        svg,
      )
    }
    node(
      "path",
      {
        d: `M14,${top + 2 * step}L14,${top + 9 * step}M10,${top + 2 * step}L14,${top + 2 * step}M10,${top + 9 * step}L14,${top + 9 * step}M14,${top + 5 * step}L20,${top + 5 * step}`,
        stroke: "var(--ink)",
        fill: "none",
      },
      svg,
    )

    if (mode === "histogram") {
      values.forEach((value, i) => {
        const y = top + i * step - 3
        node("rect", { x: left, y, width, height: 6, fill: "var(--ink-5)" }, svg)
        node(
          "rect",
          { x: left, y, width: value * width, height: 6, fill: i === hotRow ? "var(--hot)" : i === focus ? "var(--ink)" : "var(--ink-2)" },
          svg,
        )
      })
    } else if (mode === "profile") {
      const points = values.map((value, i) => `${left + value * width},${top + i * step}`)
      const area =
        `M${left},${top} ` +
        values.map((value, i) => `L${left + value * width},${top + i * step}`).join(" ") +
        ` L${left},${top + (rows - 1) * step}Z`
      node("path", { d: area, fill: "rgb(255 255 255 / .07)", stroke: "none" }, svg)
      node("path", { d: `M${points.join("L")}`, stroke: "var(--ink)", fill: "none", "stroke-width": 1.2 }, svg)
      values.forEach((value, i) =>
        node("circle", { cx: left + value * width, cy: top + i * step, r: 2.4, fill: i === hotRow ? "var(--hot)" : "var(--ink)" }, svg),
      )
    } else {
      const segments = 10
      const cell = 24
      values.forEach((value, i) => {
        const y = top + i * step - 4
        for (let s = 0; s < segments; s++) {
          const lit = s < Math.round(value * segments)
          node(
            "rect",
            { x: left + s * cell, y, width: cell - 3, height: 7, fill: lit ? (i === focus ? "var(--ink)" : "var(--ink-2)") : "var(--ink-5)" },
            svg,
          )
        }
      })
    }
  }

  render()

  const update = () => {
    for (let i = 0; i < rows; i++) {
      const pull = i === focus ? 0.14 : 0
      values[i] = clamp01(values[i] + (Math.random() - 0.5) * 0.08 + pull * (1 - values[i]) * 0.3)
    }
    if (mode === "profile") {
      for (let pass = 0; pass < 2; pass++) for (let i = 1; i < rows - 1; i++) values[i] = (values[i - 1] + values[i] * 2 + values[i + 1]) / 4
    }
    hotRow = Math.floor(Math.random() * rows)
    render()
  }
  setInterval(update, 900)

  panel.addEventListener("pointermove", (event) => {
    const rect = panel.getBoundingClientRect()
    const row = clamp(Math.floor(((event.clientY - rect.top) / rect.height) * rows), 0, rows - 1)
    if (row === focus) return
    focus = row
    values[row] = clamp01(values[row] + 0.05)
    sounds.ruler(row, rows, event.clientX)
    render()
  })
}

/* ── pointer variants ─────────────────────────────────────────────────── */

const pointerModes = ["crosshair", "ring", "field", "steering", "combined"] as const
const targets = [
  { x: 75, y: 66 },
  { x: 196, y: 156 },
  { x: 130, y: 112 },
]

for (const mode of pointerModes) {
  const panel = document.createElement("div")
  panel.className = "panel pointer-panel"
  document.querySelector("#pointers")!.append(panel)
  const svg = node("svg", { viewBox: "0 0 260 220" }, panel)

  node("circle", { cx: 130, cy: 112, r: 8, fill: "none", stroke: "var(--ink)", "stroke-width": 1 }, svg)
  node("circle", { cx: 130, cy: 112, r: 1.2, fill: "var(--ink)" }, svg)
  for (const target of targets.slice(0, 2)) {
    node("rect", { x: target.x - 12, y: target.y - 12, width: 24, height: 24, fill: "none", stroke: "var(--ink-4)", "stroke-width": 1 }, svg)
  }
  const marks = node("g", {}, svg)

  const pointer = { x: 130, y: 112, inside: false, near: -1 }
  const render = () => {
    marks.replaceChildren()
    if (!pointer.inside) return
    const { x, y } = pointer
    const nearest = targets.reduce(
      (best, target, index) => {
        const distance = Math.hypot(target.x - x, target.y - y)
        return distance < best.distance ? { distance, index } : best
      },
      { distance: Infinity, index: -1 },
    )
    pointer.near = nearest.index

    if (mode === "crosshair" || mode === "combined") {
      node("path", { d: `M0,${y}L260,${y}M${x},0L${x},220`, stroke: "var(--ink-5)", fill: "none" }, marks)
      const main = targets[2]
      if (Math.abs(main.y - y) < 40) node("path", { d: `M${main.x - 14},${y}L${main.x + 14},${y}`, stroke: "var(--hot)", fill: "none" }, marks)
      if (Math.abs(main.x - x) < 40) node("path", { d: `M${x},${main.y - 14}L${x},${main.y + 14}`, stroke: "var(--hot)", fill: "none" }, marks)
    }

    if (mode === "ring") {
      node("circle", { cx: x, cy: y, r: 9, fill: "none", stroke: "var(--ink)", "stroke-width": 1 }, marks)
      node("circle", { cx: x, cy: y, r: 1.4, fill: "var(--ink)" }, marks)
      if (nearest.index >= 0 && nearest.distance < 140) {
        const target = targets[nearest.index]
        node("path", { d: `M${x},${y}L${target.x},${target.y}`, stroke: "var(--ink-3)", fill: "none", "stroke-dasharray": "3 3" }, marks)
      }
    }

    if (mode === "field" || mode === "combined") {
      node("circle", { cx: x, cy: y, r: 2, fill: "var(--ink)" }, marks)
      targets.forEach((target, index) => {
        const distance = Math.hypot(target.x - x, target.y - y)
        if (distance > 150) return
        const alpha = clamp01(1 - distance / 150)
        const arm = 6
        const half = 18
        const color = index === nearest.index ? "var(--hot)" : "var(--ink)"
        const d = [
          `M${target.x - half},${target.y - half + arm}L${target.x - half},${target.y - half}L${target.x - half + arm},${target.y - half}`,
          `M${target.x + half - arm},${target.y - half}L${target.x + half},${target.y - half}L${target.x + half},${target.y - half + arm}`,
          `M${target.x + half},${target.y + half - arm}L${target.x + half},${target.y + half}L${target.x + half - arm},${target.y + half}`,
          `M${target.x - half + arm},${target.y + half}L${target.x - half},${target.y + half}L${target.x - half},${target.y + half - arm}`,
        ].join("")
        node("path", { d, stroke: color, fill: "none", opacity: alpha }, marks)
      })
    }

    if (mode === "steering" || mode === "combined") {
      const main = targets[2]
      const dx = x - main.x
      const dy = y - main.y
      const length = Math.hypot(dx, dy)
      if (length > 10) {
        node("path", { d: `M${main.x},${main.y}L${x},${y}`, stroke: "var(--hot)", fill: "none" }, marks)
        const ticks: string[] = []
        for (let i = 1; i <= 8; i++) {
          const ratio = i / 8
          const tx = main.x + dx * ratio
          const ty = main.y + dy * ratio
          const nx = -dy / length
          const ny = dx / length
          const size = i % 4 === 0 ? 5 : 2.5
          ticks.push(`M${tx + nx * size},${ty + ny * size}L${tx - nx * size},${ty - ny * size}`)
        }
        node("path", { d: ticks.join(""), stroke: "var(--ink-2)", fill: "none" }, marks)
      }
    }
  }

  const move = (event: PointerEvent) => {
    const rect = panel.getBoundingClientRect()
    pointer.x = ((event.clientX - rect.left) / rect.width) * 260
    pointer.y = ((event.clientY - rect.top) / rect.height) * 220
    pointer.inside = true
    const before = pointer.near
    render()
    if (pointer.near !== before && pointer.near >= 0) sounds.knobHover(event.clientX)
  }
  panel.addEventListener("pointermove", move)
  panel.addEventListener("pointerenter", () => {
    pointer.inside = true
  })
  panel.addEventListener("pointerleave", () => {
    pointer.inside = false
    render()
  })
  panel.addEventListener("pointerdown", (event) => sounds.knobGrab(event.clientX))
  panel.addEventListener("pointerup", (event) => sounds.knobRelease(event.clientX))
  pointer.inside = true
  pointer.x = 130
  pointer.y = 96
  render()
}

/* ── tray variants ────────────────────────────────────────────────────── */

const trayModes = ["modules", "tmux", "gauges"] as const
const trays = document.createElement("div")
trays.className = "trays"
document.querySelector("#trays")!.append(trays)

for (const mode of trayModes) {
  const strip = document.createElement("div")
  strip.className = "tray-panel"
  trays.append(strip)
  let live = true

  if (mode === "modules") {
    strip.innerHTML = `
      <div class="group"><i style="width:8px;height:8px" data-live></i><i style="width:26px;height:2px" data-lit></i><i style="width:16px;height:2px"></i></div>
      <div class="group"><i style="width:20px;height:2px" data-lit></i><i style="width:12px;height:2px"></i><i style="width:30px;height:2px"></i><i style="width:10px;height:2px" data-lit></i></div>
      <div class="group"><i style="width:14px;height:2px"></i><i style="width:2px;height:8px" data-lit></i><i style="width:2px;height:8px" data-lit></i><i style="width:6px;height:6px"></i></div>`
  } else if (mode === "tmux") {
    strip.innerHTML = `
      <div class="group"><span class="block" data-live></span><i style="width:20px;height:2px" data-lit></i><i style="width:12px;height:2px"></i></div>
      <div class="group"><span class="tick"></span><span class="tick"></span><span class="tick"></span><span class="tick"></span><span class="tick"></span><span class="tick"></span></div>
      <div class="group"><i style="width:14px;height:2px" data-lit></i><i style="width:12px;height:12px" data-lit></i></div>`
  } else {
    strip.innerHTML = `
      <div class="group"><span class="spark"><b data-machine></b><b data-machine></b><b data-machine></b><b data-machine></b><b data-machine></b></span></div>
      <div class="group"><svg class="gauge" viewBox="0 0 34 34"><circle cx="17" cy="17" r="14"></circle><circle class="value" cx="17" cy="17" r="14" transform="rotate(-90 17 17)"></circle></svg></div>
      <div class="group"><span class="pips"><u data-on></u><u data-on></u><u></u><u data-pin></u></span></div>`
  }

  const sync = () => {
    const block = strip.querySelector(".block")
    block?.toggleAttribute("data-live", live)
    const gauge = strip.querySelector<SVGCircleElement>(".gauge .value")
    if (gauge) gauge.style.strokeDasharray = `${live ? 60 : 20} 100`
    strip.querySelectorAll(".spark b").forEach((bar, index) => {
      ;(bar as HTMLElement).style.height = `${4 + Math.round(Math.random() * 10 + (live ? 2 : -2))}px`
      bar.setAttribute("data-machine", "")
      if (index === 4) bar.style.opacity = "0.4"
    })
  }
  sync()
  setInterval(sync, 1200)

  strip.addEventListener("pointerdown", (event) => {
    live = !live
    sync()
    if (live) sounds.menuReady(event.clientX)
    else sounds.menuFailed?.(event.clientX)
  })
}

/* ── buffer states ────────────────────────────────────────────────────── */

const stateHost = document.querySelector("#states")!
const fills = [0, 0.45, 1]
const states = ["", "hover", "generating", "holding", "dragging"]
for (const fill of fills) {
  for (const state of states) {
    const cell = document.createElement("div")
    cell.className = "state"
    const knob = document.createElement("button")
    knob.className = "knob"
    knob.type = "button"
    knob.setAttribute("aria-label", "knob state")
    knob.style.setProperty("--fill", String(fill))
    if (state) knob.dataset[state] = ""
    if (state === "hover") knob.dataset.hover = ""
    cell.append(knob)
    stateHost.append(cell)
    knob.addEventListener("pointerenter", () => sounds.knobHover(centerOf(knob).x))
    knob.addEventListener("pointerdown", () => sounds.knobGrab(centerOf(knob).x))
    knob.addEventListener("pointerup", () => sounds.knobRelease(centerOf(knob).x))
  }
}

/* ── sound pads ───────────────────────────────────────────────────────── */

const padHost = document.querySelector("#pads")!
const padShapes = ["circle", "square", "diamond", "dash", "triple"]
const actions: ((x: number) => unknown)[] = [
  (x) => sounds.knobHover(x),
  (x) => sounds.knobGrab(x),
  (x) => sounds.knobRelease(x),
  (x) => sounds.spawn(x),
  (x) => sounds.take(x),
  (x) => sounds.menuReady(x),
  (x) => sounds.pin(x),
  (x) => sounds.collapse(x),
  (x) => sounds.boxCreate(x),
  (x) => sounds.ruler(5, 10, x),
  (x) => sounds.graduation(0.6, true, x),
  (x) => sounds.holdSweep(x, 0.6),
]

actions.forEach((action, index) => {
  const pad = document.createElement("button")
  pad.className = "pad"
  pad.type = "button"
  pad.dataset.shape = padShapes[index % padShapes.length]
  pad.setAttribute("aria-label", "sound")
  padHost.append(pad)
  let bed: { stop(): void } | undefined

  if (index === actions.length - 1) {
    pad.dataset.hold = ""
    pad.addEventListener("pointerdown", (event) => {
      pad.setPointerCapture(event.pointerId)
      bed = sounds.bed(0.5, 0.6, event.clientX)
      sounds.knobGrab(event.clientX)
    })
    const stop = (event: PointerEvent) => {
      bed?.stop()
      bed = undefined
      sounds.knobRelease(event.clientX)
    }
    pad.addEventListener("pointerup", stop)
    pad.addEventListener("lostpointercapture", stop)
  } else {
    pad.addEventListener("click", (event) => {
      action(event.clientX)
      pad.setAttribute("data-hit", "")
      setTimeout(() => pad.removeAttribute("data-hit"), 160)
    })
  }
})
