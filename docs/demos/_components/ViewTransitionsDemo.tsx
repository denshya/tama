import { State, StateArray, StateReconciler } from "@denshya/reactive"
import { Tama } from "@denshya/tama"

interface Row {
  readonly id: number
  readonly label: string
}

const seed: Row[] = [
  { id: 1, label: "Alpha" },
  { id: 2, label: "Bravo" },
  { id: 3, label: "Charlie" },
  { id: 4, label: "Delta" },
]

type TransitionDocument = Document & {
  startViewTransition?: (update: () => void) => unknown
}

export function ViewTransitionsDemo(this: Tama.Component) {
  const rows = new StateArray<Row>(seed.map(row => ({ ...row })))
  rows.reconciler = StateReconciler.IDENTITY

  const dialogOpen = new State(false)
  const forceFallback = new State(false)
  const supported = typeof document !== "undefined" && typeof (document as TransitionDocument).startViewTransition === "function"
  const mode = forceFallback.to(value => value || supported === false ? "fallback" : "native")

  const transition = (update: () => void) => {
    if (supported === false || forceFallback.get()) {
      update()
      return
    }

    const start = (document as TransitionDocument).startViewTransition
    if (start == null) {
      update()
      return
    }

    try {
      start.call(document, update)
    } catch {
      update()
    }
  }

  const rotate = () => {
    const next = [...rows.get()]
    const first = next.shift()
    if (first != null) next.push(first)
    transition(() => rows.set(next))
  }

  const reverse = () => {
    const next = [...rows.get()].reverse()
    transition(() => rows.set(next))
  }

  const openDialog = () => transition(() => dialogOpen.set(true))
  const closeDialog = () => transition(() => dialogOpen.set(false))

  if (typeof document !== "undefined") {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || dialogOpen.get() === false) return
      closeDialog()
    }

    document.addEventListener("keydown", onKeyDown)
    this.disposal.add(() => document.removeEventListener("keydown", onKeyDown))
  }

  return (
    <div className="demo-view-transitions">
      <p className="demo-view-transitions__note">
        Reorder the rows or open the dialog. The demo uses the native API when it exists and applies the change directly otherwise.
      </p>

      <p className="demo-view-transitions__status">
        <span>Native API: <strong>{supported ? "available" : "not available"}</strong></span>
        <span>Mode: <strong>{mode}</strong></span>
      </p>

      <div className="demo-view-transitions__toolbar">
        <button type="button" on={{ click: rotate }}>Rotate rows</button>
        <button type="button" on={{ click: reverse }}>Reverse rows</button>
        <button type="button" on={{ click: openDialog }}>Open dialog</button>
        <button type="button" on={{ click: () => forceFallback.set(value => !value) }}>
          Fallback: {forceFallback.to(value => value ? "on" : "off")}
        </button>
      </div>

      <ol className="demo-view-transitions__list">
        {rows.map(row => (
          <li
            className="demo-view-transitions__row"
            style={{ viewTransitionName: `demo-vt-row-${row.id}` }}
          >
            <span className="demo-view-transitions__index">{row.id}</span>
            <span>{row.label}</span>
          </li>
        ))}
      </ol>

      <div
        className="demo-view-transitions__overlay"
        mounted={dialogOpen}
      >
        <div
          className="demo-view-transitions__backdrop"
          aria-hidden="true"
          on={{ click: closeDialog }}
        />
        <section
          className="demo-view-transitions__dialog"
          role="dialog"
          aria-modal="true"
          ariaLabel="Transition dialog"
          style={{ viewTransitionName: "demo-vt-dialog" }}
        >
          <h3>Transition dialog</h3>
          <p>The overlay opens and closes through the same transition function.</p>
          <button type="button" on={{ click: closeDialog }}>Close</button>
        </section>
      </div>
    </div>
  )
}
