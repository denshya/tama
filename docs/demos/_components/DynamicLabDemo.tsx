import { State, StateArray } from "@denshya/reactive"
import { Tama } from "@denshya/tama"

const widgetKeys = ["counter", "note", "palette", "toggle"] as const
type WidgetKey = (typeof widgetKeys)[number]

const widgetTitles: Record<WidgetKey, string> = {
  counter: "Counter",
  note: "Note",
  palette: "Palette",
  toggle: "Toggle",
}

function CounterWidget() {
  const count = new State(0)

  return (
    <div className="demo-dynamic-lab__widget">
      <p className="demo-dynamic-lab__eyebrow">Counter widget</p>
      <button type="button" on={{ click: () => count.set(value => value + 1) }}>
        Count: {count}
      </button>
    </div>
  )
}

function NoteWidget() {
  const note = new State("Cached widgets keep their state.")

  return (
    <div className="demo-dynamic-lab__widget">
      <p className="demo-dynamic-lab__eyebrow">Note widget</p>
      <label className="demo-field">
        <span>Text</span>
        <input value={note} ariaLabel="Cached note" />
      </label>
      <p className="demo-dynamic-lab__preview">{note.to(value => value.trim() || "Empty note")}</p>
    </div>
  )
}

function PaletteWidget() {
  const color = new State("#3f7f6f")

  return (
    <div className="demo-dynamic-lab__widget">
      <p className="demo-dynamic-lab__eyebrow">Palette widget</p>
      <div className="demo-dynamic-lab__palette">
        <input type="color" value={color} ariaLabel="Cached color" />
        <span className="demo-dynamic-lab__swatch" style={{ background: color }} />
        <span>{color}</span>
      </div>
    </div>
  )
}

function ToggleWidget() {
  const enabled = new State(false)

  return (
    <div className="demo-dynamic-lab__widget">
      <p className="demo-dynamic-lab__eyebrow">Toggle widget</p>
      <button
        type="button"
        className={enabled.to(value => value ? "is-active" : "")}
        on={{ click: () => enabled.set(value => !value) }}
      >
        {enabled.to(value => value ? "On" : "Off")}
      </button>
    </div>
  )
}

function WidgetHost(props: { widget: WidgetKey }) {
  switch (props.widget) {
    case "note": return <NoteWidget />
    case "palette": return <PaletteWidget />
    case "toggle": return <ToggleWidget />
    default: return <CounterWidget />
  }
}

function DynamicSlot(this: Tama.Component, props: { active: State<WidgetKey>; generation: number }) {
  const slotActive = new State(props.active.get())
  const link = props.active.subscribe(value => slotActive.set(value))
  this.disposal.add(link)

  return (
    <section className="demo-dynamic-lab__slot" ariaLabel="Dynamic widget slot">
      <header className="demo-dynamic-lab__slot-head">
        <span>Slot {props.generation}</span>
        <span>Active key: {slotActive}</span>
      </header>
      <div className="demo-dynamic-lab__stage">
        {Tama.Dynamic(WidgetHost, { widget: slotActive })}
      </div>
    </section>
  )
}

export function DynamicLabDemo() {
  const active = new State<WidgetKey>("counter")
  const ledger = new State<WidgetKey[]>(["counter"])
  const slots = new StateArray<number>([1])
  let nextSlot = 2

  const cacheSize = ledger.to(keys => keys.length)
  const canReuse = State.combine([ledger, active], (keys, current) => keys.some(key => key !== current))

  const choose = (key: WidgetKey) => {
    if (active.get() === key) return
    active.set(key)
    if (ledger.get().includes(key)) return
    ledger.set([...ledger.get(), key])
  }

  const reuse = () => {
    const next = ledger.get().find(key => key !== active.get())
    if (next != null) active.set(next)
  }

  const resetSlot = () => {
    ledger.set([active.get()])
    slots.set([])
    slots.push(nextSlot++)
  }

  return (
    <div className="demo-dynamic-lab">
      <p className="demo-dynamic-lab__note">
        The helper caches inflated views by prop value. Return to a key and the widget comes back with its state.
      </p>

      <p className="demo-dynamic-lab__status">
        <span>Active key: <strong>{active}</strong></span>
        <span>Cache keys: <strong>{cacheSize}</strong></span>
      </p>

      <div className="demo-dynamic-lab__toolbar">
        {widgetKeys.map(key => (
          <button
            type="button"
            className={active.to(value => value === key ? "is-active" : "")}
            on={{ click: () => choose(key) }}
          >
            {widgetTitles[key]}
          </button>
        ))}
        <button type="button" disabled={canReuse.to(value => !value)} on={{ click: reuse }}>
          Reuse cached
        </button>
        <button type="button" on={{ click: resetSlot }}>Reset slot</button>
      </div>

      {slots.map(generation => (
        <DynamicSlot active={active} generation={generation} />
      ))}
    </div>
  )
}
