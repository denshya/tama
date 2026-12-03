import { State } from "@denshya/reactive"
import { Tama, WebInflator, WebJSXSerializer } from "@denshya/tama"

function IslandWidget() {
  const count = new State(0)

  return (
    <div className="demo-ssr-island__widget">
      <p className="demo-ssr-island__eyebrow">Island counter</p>
      <output className="demo-ssr-island__value">{count}</output>
      <button type="button" on={{ click: () => count.set(value => value + 1) }}>Increment</button>
    </div>
  )
}

export function SsrIslandDemo(this: Tama.Component) {
  const source = new WebJSXSerializer().toString(<IslandWidget />)

  const showSource = (node: HTMLPreElement | null) => {
    if (node == null) return
    node.textContent = source
  }

  const mountIsland = (node: HTMLDivElement | null) => {
    if (node == null) return

    queueMicrotask(() => {
      if (node.isConnected === false || this.disposal.signal.aborted) return

      const view = new WebInflator().inflate(<IslandWidget />)
      node.replaceChildren(view)

      this.disposal.add(() => {
        if (view instanceof Element) view.remove()
      })
    })
  }

  return (
    <div className="demo-ssr-island">
      <p className="demo-ssr-island__note">
        The serialized markup is static. The live island is a fresh client mount, not DOM-preserving hydration.
      </p>

      <div className="demo-ssr-island__columns">
        <section className="demo-ssr-island__column">
          <h3>Serialized HTML</h3>
          <pre className="demo-ssr-island__source" ref={showSource} ariaLabel="Serialized widget HTML" />
        </section>

        <section className="demo-ssr-island__column">
          <h3>Client island</h3>
          <div className="demo-ssr-island__island" ref={mountIsland}>
            <p>Mounting...</p>
          </div>
        </section>
      </div>
    </div>
  )
}
