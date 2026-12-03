import { State, StateArray, StateReconciler } from "@denshya/reactive"

class BenchRow {
  readonly selected = new State(false)

  constructor(readonly id: number, readonly label: string) {}
}

const buildRows = (generation: number) => Array.from({ length: 1_000 }, (_, index) => {
  const id = index + 1
  const label = generation === 0 ? `Row ${id}` : `Row ${id} v${generation}`

  return new BenchRow(id, label)
})

export const BenchPlaygroundDemo = () => {
  const rows = new StateArray<BenchRow>(buildRows(0))
  rows.reconciler = StateReconciler.IDENTITY

  const lastAction = new State("Initial render")
  const lastDuration = new State<number | null>(null)
  const rowCount = rows.to(items => items.length)
  const empty = rowCount.to(count => count === 0)

  let generation = 0
  let selectedRow: BenchRow | null = null

  const measure = (label: string, action: () => void) => {
    const started = performance.now()
    action()
    lastAction.set(label)
    lastDuration.set(performance.now() - started)
  }

  const fill = () => {
    selectedRow = null
    rows.set(buildRows(generation))
  }

  const replaceAll = () => {
    generation++
    selectedRow = null
    rows.set(rows.get().map(row => new BenchRow(row.id, `Row ${row.id} v${generation}`)))
  }

  const swapRows = () => {
    const items = rows.get()
    if (items.length < 3) return

    const next = items.slice()
    const swapped = next[0]
    next[0] = next[2]
    next[2] = swapped
    rows.set(next)
  }

  const selectRow = () => {
    const items = rows.get()
    if (items.length === 0) return

    const row = items[Math.min(1, items.length - 1)]
    if (selectedRow === row) {
      row.selected.set(false)
      selectedRow = null
      return
    }

    selectedRow?.selected.set(false)
    selectedRow = row
    row.selected.set(true)
  }

  const removeRow = () => {
    const items = rows.get()
    if (items.length === 0) return

    const [removed] = rows.splice(Math.min(1, items.length - 1), 1)
    if (removed === selectedRow) selectedRow = null
  }

  const clearRows = () => {
    selectedRow = null
    rows.set([])
  }

  const runAll = () => measure("Run all", () => {
    fill()
    replaceAll()
    swapRows()
    selectRow()
    removeRow()
    clearRows()
    fill()
  })

  return (
    <div className="demo-bench-playground">
      <div className="demo-bench-playground__toolbar" role="group" ariaLabel="Benchmark operations">
        <button type="button" on={{ click: () => measure("Create 1,000", fill) }}>Create 1,000</button>
        <button type="button" disabled={empty} on={{ click: () => measure("Replace all", replaceAll) }}>Replace all</button>
        <button type="button" disabled={empty} on={{ click: () => measure("Swap two rows", swapRows) }}>Swap two rows</button>
        <button type="button" disabled={empty} on={{ click: () => measure("Select row", selectRow) }}>Select row</button>
        <button type="button" disabled={empty} on={{ click: () => measure("Remove row", removeRow) }}>Remove row</button>
        <button type="button" disabled={empty} on={{ click: () => measure("Clear", clearRows) }}>Clear</button>
        <button type="button" on={{ click: runAll }}>Run all</button>
      </div>

      <p className="demo-bench-playground__stats">
        <span>Last action: <strong>{lastAction}</strong></span>
        <span>Duration: <strong>{lastDuration.to(value => value == null ? "No measurement yet" : `${value.toFixed(2)} ms`)}</strong></span>
        <span>Rows: <strong>{rowCount.to(count => `${count}`)}</strong></span>
      </p>

      <ul className="demo-bench-playground__rows">
        {rows.map(row => (
          <li className={row.selected.to(selected => selected ? "demo-bench-playground__row is-selected" : "demo-bench-playground__row")}>
            <span className="demo-bench-playground__id">{row.id}</span>
            <span>{row.label}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
