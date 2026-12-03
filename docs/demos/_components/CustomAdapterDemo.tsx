import { State } from "@denshya/reactive"
import { Tama, WebInflator } from "@denshya/tama"

class ClickController {
  readonly clicks = new State(0)
  readonly label = this.clicks.to(value => value === 1 ? "click" : "clicks")

  constructor(readonly name: string) { }

  view() {
    return <ClickView controller={this} />
  }
}

const ClickView = (props: { controller: ClickController }) => {
  const controller = props.controller

  return (
    <div className="demo-custom-adapter__card">
      <p className="demo-custom-adapter__name">{controller.name}</p>
      <button type="button" on={{ click: () => controller.clicks.set(value => value + 1) }}>
        {controller.clicks} {controller.label}
      </button>
    </div>
  )
}

interface Inflatable {
  inflate(value: unknown): unknown
}

class ClickControllerAdapter {
  constructor(private readonly inflator: Inflatable) { }

  inflate(value: unknown) {
    if (value instanceof ClickController === false) return

    return this.inflator.inflate(value.view())
  }
}

export function CustomAdapterDemo(this: Tama.Component) {
  const mount = (node: HTMLDivElement | null) => {
    if (node == null) return

    queueMicrotask(() => {
      if (node.isConnected === false || this.disposal.signal.aborted) return

      const inflator = new WebInflator
      inflator.adapters.add(ClickControllerAdapter)

      const view = inflator.inflate(new ClickController("Adapter"))
      node.replaceChildren(view)

      this.disposal.add(() => {
        if (view instanceof Element) view.remove()
      })
    })
  }

  return (
    <div className="demo-custom-adapter">
      <div className="demo-custom-adapter__grid">
        <section className="demo-custom-adapter__column">
          <h3>Class instance</h3>
          <div ref={mount} />
        </section>

        <section className="demo-custom-adapter__column">
          <h3>Normal JSX</h3>
          <ClickView controller={new ClickController("JSX")} />
        </section>
      </div>

      <p className="demo-custom-adapter__note">
        Both columns render the same view. The left one enters through an inflator adapter, the right one through a plain component.
      </p>
    </div>
  )
}
