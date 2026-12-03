import { State } from "@denshya/reactive"
import type { Tama } from "@denshya/tama"

interface Circle {
  x: number
  y: number
  diameter: number
}

const WIDTH = 640
const HEIGHT = 360
const MIN_DIAMETER = 10
const MAX_DIAMETER = 200
const DEFAULT_DIAMETER = 64
const HISTORY_LIMIT = 40

const clone = (circles: Circle[]) => circles.map(circle => ({ ...circle }))

function hitTest(circles: Circle[], x: number, y: number) {
  for (let index = circles.length - 1; index >= 0; index--) {
    const circle = circles[index]
    if (Math.hypot(x - circle.x, y - circle.y) <= circle.diameter / 2) return index
  }

  return null
}

export function CircleDrawerDemo(this: Tama.Component) {
  const circles = new State<Circle[]>([])
  const selected = new State<number | null>(null)
  const past = new State<Circle[][]>([])
  const future = new State<Circle[][]>([])

  const diameter = State.combine([circles, selected], (list, index) =>
    list[index ?? -1]?.diameter ?? DEFAULT_DIAMETER
  )

  let canvas: HTMLCanvasElement | null = null
  let adjustBase: Circle[] | null = null
  let adjustChanged = false

  const redraw = () => {
    if (canvas == null) return

    const context = canvas.getContext("2d")
    if (context == null) return

    const styles = getComputedStyle(canvas)
    const ink = styles.getPropertyValue("--fg").trim() || "#333333"
    const accent = styles.getPropertyValue("--accent").trim() || "#2563eb"
    const list = circles.get()
    const picked = selected.get()

    context.clearRect(0, 0, canvas.width, canvas.height)

    list.forEach((circle, index) => {
      const isPicked = index === picked

      context.beginPath()
      context.arc(circle.x, circle.y, circle.diameter / 2, 0, Math.PI * 2)
      if (isPicked) {
        context.fillStyle = "rgba(128, 128, 128, 0.3)"
        context.fill()
      }

      context.lineWidth = isPicked ? 3 : 2
      context.strokeStyle = isPicked ? accent : ink
      context.stroke()
    })
  }

  const record = (snapshot: Circle[]) => {
    past.set([...past.get(), clone(snapshot)].slice(-HISTORY_LIMIT))
    future.set([])
  }
  const beginAdjust = () => {
    if (selected.get() == null || adjustBase != null) return
    adjustBase = clone(circles.get())
    adjustChanged = false
  }

  const setDiameter = (value: number) => {
    const index = selected.get()
    if (index == null || Number.isFinite(value) === false) return

    const next = Math.min(MAX_DIAMETER, Math.max(MIN_DIAMETER, value))
    circles.set(circles.get().map((circle, current) =>
      current === index ? { ...circle, diameter: next } : circle
    ))
    adjustChanged = true
  }

  const commitAdjust = () => {
    if (adjustBase != null && adjustChanged) record(adjustBase)

    adjustBase = null
    adjustChanged = false
  }

  const onDiameter = (event: Event) => {
    beginAdjust()
    setDiameter((event.target as HTMLInputElement).valueAsNumber)
  }

  const travel = (from: State<Circle[][]>, to: State<Circle[][]>) => {
    const snapshot = from.get().at(-1)
    if (snapshot == null) return
    from.set(from.get().slice(0, -1))
    to.set([...to.get(), clone(circles.get())].slice(-HISTORY_LIMIT))
    circles.set(clone(snapshot))
    selected.set(null)
  }

  const undo = () => travel(past, future)
  const redo = () => travel(future, past)
  const clickCanvas = (event: MouseEvent) => {
    if (canvas == null) return
    const rect = canvas.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) return
    const x = (event.clientX - rect.left) * canvas.width / rect.width
    const y = (event.clientY - rect.top) * canvas.height / rect.height
    const index = hitTest(circles.get(), x, y)
    if (index != null) {
      selected.set(index)
      return
    }
    record(circles.get())
    circles.set([...circles.get(), { x, y, diameter: DEFAULT_DIAMETER }])
    selected.set(null)
  }

  this.disposal.add(circles.subscribe(redraw))
  this.disposal.add(selected.subscribe(redraw))

  return (
    <div className="demo-7guis-circle-drawer">
      <div className="demo-7guis-circle-drawer__toolbar">
        <button type="button" disabled={past.to(list => list.length === 0)} on={{ click: undo }}>Undo</button>
        <button type="button" disabled={future.to(list => list.length === 0)} on={{ click: redo }}>Redo</button>

        <div className="demo-7guis-circle-drawer__diameter">
          <span>Diameter {diameter.to(value => `${value}px`)}</span>
          <input
            type="range"
            min={String(MIN_DIAMETER)}
            max={String(MAX_DIAMETER)}
            step="1"
            value={diameter.to(String).readonly}
            disabled={selected.to(index => index == null)}
            on={{ focus: beginAdjust, input: onDiameter, change: commitAdjust, blur: commitAdjust }}
            ariaLabel="Diameter"
          />
          <input
            type="number"
            min={String(MIN_DIAMETER)}
            max={String(MAX_DIAMETER)}
            step="1"
            value={diameter.to(String).readonly}
            disabled={selected.to(index => index == null)}
            on={{ focus: beginAdjust, input: onDiameter, change: commitAdjust, blur: commitAdjust }}
            ariaLabel="Diameter in pixels"
          />
        </div>
      </div>

      <canvas
        ref={node => { canvas = node; redraw() }}
        className="demo-7guis-circle-drawer__canvas"
        width={WIDTH}
        height={HEIGHT}
        on={{ click: clickCanvas }}
        ariaLabel="Circle canvas"
      />

      <p className="demo-7guis-circle-drawer__hint">
        Click empty space to add a circle. Click a circle to select it.
      </p>
    </div>
  )
}
