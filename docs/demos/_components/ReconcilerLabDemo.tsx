import { State, StateArray, StateReconciler } from "@denshya/reactive"

class Row {
  constructor(readonly id: number, readonly value: number) {}
}

class VariantRow {
  constructor(readonly id: number, readonly label: string) {}
}

const byValue = (left: Row, right: Row) => left.value - right.value

const createRows = (count: number) => Array.from({ length: count }, (_, index) => new Row(index + 1, index))
const createVariants = (count: number) => Array.from({ length: count }, (_, index) => new VariantRow(index + 1, `Item ${index + 1}`))

export const ReconcilerLabDemo = () => {
  const rows = new StateArray<Row>(createRows(1000))
  rows.reconciler = StateReconciler.IDENTITY

  const variantRows = new StateArray<VariantRow>(createVariants(12))
  variantRows.reconciler = new StateReconciler<VariantRow>((left, right) => left.id === right.id)

  const rowCount = rows.to(items => items.length)
  const elapsed = new State(0)
  const action = new State("initial")
  const variantStatus = new State("Rebuild the objects to create new objects with the same ids.")

  let nextRowId = 1001
  let rebuilds = 0

  const apply = (label: string, next: Row[]) => {
    const started = performance.now()
    rows.set(next)
    elapsed.set(performance.now() - started)
    action.set(label)
  }

  const shuffle = () => {
    const next = [...rows.get()]
    for (let index = next.length - 1; index > 0; index--) {
      const target = Math.floor(Math.random() * (index + 1))
      const item = next[index]
      next[index] = next[target]
      next[target] = item
    }
    apply("shuffle", next)
  }

  const sortAscending = () => apply("sort ascending", [...rows.get()].sort(byValue))
  const sortDescending = () => apply("sort descending", [...rows.get()].sort((left, right) => right.value - left.value))

  const addRows = () => {
    const extra = Array.from({ length: 10 }, () => {
      const id = nextRowId++
      return new Row(id, id % 1000)
    })
    apply("add 10 rows", [...rows.get(), ...extra].sort(byValue))
  }

  const removeRows = () => apply("remove 10 rows", rows.get().slice(10))

  const rebuildVariants = () => {
    rebuilds++
    variantRows.set(variantRows.get().map(row => new VariantRow(row.id, row.label)))
    variantStatus.set(`Rebuilds: ${rebuilds}. New objects, same ids.`)
  }

  return (
    <div className="demo-reconciler-lab">
      <p className="demo-reconciler-lab__note">
        The main list holds 1,000 objects. Each action builds a new array and calls rows.set. The timer covers the update that follows.
      </p>

      <div className="demo-reconciler-lab__stats">
        <span>Rows: <strong>{rowCount}</strong></span>
        <span>Last reconcile: <strong>{elapsed.to(value => value.toFixed(2))} ms</strong></span>
        <span>Action: <strong>{action}</strong></span>
      </div>

      <div className="demo-reconciler-lab__actions">
        <button type="button" on={{ click: shuffle }}>Shuffle</button>
        <button type="button" on={{ click: sortAscending }}>Sort ascending</button>
        <button type="button" on={{ click: sortDescending }}>Sort descending</button>
        <button type="button" on={{ click: addRows }}>Add 10</button>
        <button type="button" on={{ click: removeRows }}>Remove 10</button>
      </div>

      <ul className="demo-reconciler-lab__rows">
        {rows.map(row => <li className="demo-reconciler-lab__row">{row.id}: {row.value}</li>)}
      </ul>

      <section className="demo-reconciler-lab__variant">
        <h3>Custom id equality</h3>
        <p className="demo-reconciler-lab__note">
          This list uses a custom reconciler. A rebuild creates new objects with the same ids, so the id match reuses the views.
        </p>
        <div className="demo-reconciler-lab__actions">
          <button type="button" on={{ click: rebuildVariants }}>Rebuild objects</button>
          <span className="demo-reconciler-lab__note">{variantStatus}</span>
        </div>
        <ul className="demo-reconciler-lab__variant-rows">
          {variantRows.map(row => (
            <li>
              <span>{row.id}</span>
              <span>{row.label}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
