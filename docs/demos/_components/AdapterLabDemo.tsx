import { State, StateArray, StateMap, StateReconciler } from "@denshya/reactive"
import { Tama } from "@denshya/tama"

class BarController {
  readonly values = new State<number[]>([26, 54, 38, 72, 46])
  add() {
    this.values.set([...this.values.get(), 18 + Math.round(Math.random() * 70)])
  }
  remove() {
    const values = this.values.get()
    if (values.length <= 1) return
    this.values.set(values.slice(0, -1))
  }
}

class MapEntry {
  readonly value: State<string>
  constructor(readonly key: string, value: string) { this.value = new State(value) }
}

function MapEditor(this: Tama.Component) {
  const map = new StateMap<string, string>([["tone", "mint"], ["density", "cozy"]])
  const entries = new StateArray<MapEntry>([])
  const cache = new Map<string, MapEntry>()
  const keyDraft = new State("")
  const valueDraft = new State("")
  entries.reconciler = StateReconciler.IDENTITY
  const mirror = () => {
    const next: MapEntry[] = []
    for (const [key, value] of map) {
      let entry = cache.get(key)
      if (entry == null) {
        entry = new MapEntry(key, value)
        cache.set(key, entry)
      } else {
        entry.value.set(value)
      }
      next.push(entry)
    }
    entries.set(next)
  }
  mirror()
  this.disposal.add(map.subscribe(mirror))
  const add = (event: Event) => {
    event.preventDefault()
    const key = keyDraft.get().trim()
    if (key === "") return
    map.set(key, valueDraft.get())
    keyDraft.set("")
    valueDraft.set("")
  }
  return (
    <form className="demo-adapter-lab__map" on={{ submit: add }}>
      <div className="demo-adapter-lab__row">
        <label className="demo-field">
          <span>Key</span>
          <input value={keyDraft} placeholder="tone" />
        </label>
        <label className="demo-field">
          <span>Value</span>
          <input value={valueDraft} placeholder="mint" />
        </label>
        <button type="submit">Set</button>
      </div>
      <ul className="demo-adapter-lab__entries">
        {entries.map(entry => (
          <li className="demo-adapter-lab__entry">
            <code>{entry.key}</code>
            <span>{entry.value}</span>
            <button type="button" aria-label={`Delete ${entry.key}`} on={{ click: () => map.delete(entry.key) }}>Remove</button>
          </li>
        ))}
      </ul>
    </form>
  )
}

function BarChart(this: Tama.Component, props: { values: State<number[]> }) {
  const canvasRef = { current: null as HTMLCanvasElement | null }
  const draw = () => {
    const canvas = canvasRef.current
    if (canvas == null) return
    const context = canvas.getContext("2d")
    if (context == null) return
    const values = props.values.get()
    const { width, height } = canvas
    const accent = getComputedStyle(canvas).getPropertyValue("--accent-base").trim() || "#3451d1"
    const slot = (width - 16) / Math.max(values.length, 1)
    const barWidth = Math.max(slot - 8, 2)
    context.clearRect(0, 0, width, height)
    context.fillStyle = accent
    for (let index = 0; index < values.length; index++) {
      const barHeight = (values[index] / 100) * (height - 24)
      context.fillRect(16 + index * slot, height - barHeight, barWidth, barHeight)
    }
  }
  this.disposal.add(props.values.subscribe(draw))
  return <canvas ref={node => { canvasRef.current = node; queueMicrotask(draw) }} width={420} height={160} className="demo-adapter-lab__canvas" aria-label="Bar chart" />
}

function TextEditor(this: Tama.Component) {
  const text = new State("Plain text lives in a State. Edit it here.")
  const editorRef = { current: null as HTMLDivElement | null }
  this.disposal.add(text.subscribe(value => {
    const editor = editorRef.current
    if (editor != null && editor.textContent !== value) editor.textContent = value
  }))
  return (
    <div className="demo-adapter-lab__editor">
      <div
        ref={node => { editorRef.current = node; if (node != null) node.textContent = text.get() }}
        className="demo-adapter-lab__content"
        contentEditable="true"
        role="textbox"
        aria-label="Contenteditable editor"
        aria-multiline="true"
        on={{ input: (event: Event) => text.set((event.target as HTMLElement).textContent ?? "") }}
      />
      <div className="demo-adapter-lab__row">
        <span>{text.to(value => `${value.length} characters`)}</span>
        <button type="button" on={{ click: () => text.set("Reset from the model.") }}>Reset</button>
      </div>
    </div>
  )
}

export const AdapterLabDemo = () => {
  const controller = new BarController()
  const rotateX = new State("-16")
  const rotateY = new State("28")
  const transform = State.combine([rotateX, rotateY], (x, y) => `rotateX(${x}deg) rotateY(${y}deg)`)
  return (
    <div className="demo-adapter-lab">
      <div className="demo-adapter-lab__grid">
        <section className="demo-adapter-lab__panel">
          <h3>Controller and canvas</h3>
          <p>The class owns the values. The canvas only draws them.</p>
          <BarChart values={controller.values} />
          <div className="demo-adapter-lab__row">
            <button type="button" on={{ click: () => controller.add() }}>Add bar</button>
            <button type="button" on={{ click: () => controller.remove() }}>Remove bar</button>
            <span className="demo-adapter-lab__count">{controller.values.to(values => `${values.length} bars`)}</span>
          </div>
        </section>
        <section className="demo-adapter-lab__panel">
          <h3>StateMap editor</h3>
          <p>Map mutations mirror into a live row list.</p>
          <MapEditor />
        </section>
        <section className="demo-adapter-lab__panel">
          <h3>Contenteditable</h3>
          <p>Text goes in and out through one State.</p>
          <TextEditor />
        </section>
        <section className="demo-adapter-lab__panel">
          <h3>CSS 3D cube</h3>
          <p>Two range inputs write one transform string.</p>
          <div className="demo-adapter-lab__cube-scene">
            <div className="demo-adapter-lab__cube" style={{ transform }}>
              <div className="demo-adapter-lab__face demo-adapter-lab__face--front">Tama</div>
              <div className="demo-adapter-lab__face demo-adapter-lab__face--back">State</div>
              <div className="demo-adapter-lab__face demo-adapter-lab__face--right">Canvas</div>
              <div className="demo-adapter-lab__face demo-adapter-lab__face--left">Map</div>
              <div className="demo-adapter-lab__face demo-adapter-lab__face--top">CSS</div>
              <div className="demo-adapter-lab__face demo-adapter-lab__face--bottom">DOM</div>
            </div>
          </div>
          <label className="demo-field">
            <span>Rotate X {rotateX}°</span>
            <input type="range" min="-60" max="60" value={rotateX} />
          </label>
          <label className="demo-field">
            <span>Rotate Y {rotateY}°</span>
            <input type="range" min="-60" max="60" value={rotateY} />
          </label>
        </section>
      </div>
    </div>
  )
}
