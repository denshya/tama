import { State } from "@denshya/reactive"
import { Tama } from "@denshya/tama"

function SiblingCounter() {
  const count = new State(0)

  return (
    <div className="demo-error-boundary__sibling">
      <p className="demo-error-boundary__label">Sibling counter</p>
      <output className="demo-error-boundary__count">{count}</output>
      <button type="button" on={{ click: () => count.set(value => value + 1) }}>Increment</button>
    </div>
  )
}

function FailingChild(props: { attempt: number }) {
  if (props.attempt === 0) throw new Error("The child could not render.")

  return (
    <div className="demo-error-boundary__child">
      <strong>Child restored</strong>
      <p>The retry mounted a fresh child instance.</p>
    </div>
  )
}

function Boundary(this: Tama.Component) {
  const failure = new State("")
  let attempt = 0

  const child = () => (
    <div className="demo-error-boundary__slot">
      <FailingChild attempt={attempt} />
    </div>
  )

  const retry = () => {
    attempt = 1
    failure.set("")
    this.view.set(child())
  }

  const fallback = () => (
    <div className="demo-error-boundary__fallback" role="alert">
      <strong>Fallback view</strong>
      <p>{failure}</p>
      <p>The parent and the sibling never left the page.</p>
      <button type="button" on={{ click: retry }}>Retry</button>
    </div>
  )

  this.tree.catch(thrown => {
    failure.set(thrown instanceof Error ? thrown.message : String(thrown))
    const signal = this.disposal.signal
    queueMicrotask(() => {
      if (signal.aborted) return
      this.view.set(fallback())
    })
  })

  return child()
}

export const ErrorBoundaryDemo = () => {
  return (
    <div className="demo-error-boundary">
      <p className="demo-error-boundary__note">
        The failing child is isolated to the boundary slot. The parent panel and the sibling keep their nodes and their state.
      </p>

      <div className="demo-error-boundary__grid">
        <section className="demo-error-boundary__panel">
          <h3>Parent and sibling</h3>
          <p className="demo-error-boundary__text">This panel is outside the boundary.</p>
          <SiblingCounter />
        </section>

        <section className="demo-error-boundary__panel">
          <h3>Boundary slot</h3>
          <Boundary />
        </section>
      </div>
    </div>
  )
}
