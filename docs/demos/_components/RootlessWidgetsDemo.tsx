import { State } from "@denshya/reactive"
import { Tama, WebInflator } from "@denshya/tama"

function CounterWidget() {
  const count = new State(0)

  return (
    <div className="demo-rootless-widgets__widget">
      <button type="button" on={{ click: () => count.set(value => value + 1) }}>
        Clicks: {count}
      </button>
    </div>
  )
}

function ColorWidget() {
  const color = new State("#3f7f6f")

  return (
    <div className="demo-rootless-widgets__widget">
      <input type="color" value={color} ariaLabel="Widget color" />
      <span className="demo-rootless-widgets__swatch" style={{ background: color }} />
    </div>
  )
}

function NameWidget() {
  const name = new State("Ada")
  const badge = name.to(value => value.trim() || "anonymous")

  return (
    <div className="demo-rootless-widgets__widget">
      <label className="demo-field">
        <span>Name</span>
        <input value={name} ariaLabel="Badge name" />
      </label>
      <span className="demo-rootless-widgets__badge">{badge}</span>
    </div>
  )
}

const widgets = [
  { id: "counter", title: "Counter", create: () => <CounterWidget /> },
  { id: "color", title: "Color picker", create: () => <ColorWidget /> },
  { id: "name", title: "Name badge", create: () => <NameWidget /> },
]

export function RootlessWidgetsDemo(this: Tama.Component) {
  const mount = (create: () => unknown) => (node: HTMLDivElement | null) => {
    if (node == null) return

    queueMicrotask(() => {
      if (node.isConnected === false || this.disposal.signal.aborted) return

      const view = new WebInflator().inflate(create())
      node.replaceChildren(view)

      this.disposal.add(() => {
        if (view instanceof Element) view.remove()
      })
    })
  }

  return (
    <div className="demo-rootless-widgets">
      <p className="demo-rootless-widgets__note">
        Three widgets. Three independent states. Three inflators. No provider connects them.
      </p>

      <div className="demo-rootless-widgets__grid">
        {widgets.map(widget => (
          <section className="demo-rootless-widgets__cell" ariaLabel={widget.id}>
            <h3>{widget.title}</h3>
            <div ref={mount(widget.create)} />
          </section>
        ))}
      </div>
    </div>
  )
}
