import { State, StateArray, StateReconciler } from "@denshya/reactive"

class Row {
  readonly label: State<string>

  constructor(readonly id: number, label: string) {
    this.label = new State(label)
  }
}

let nextId = 1

const createRow = (label: string) => new Row(nextId++, label)
const createSeed = () => ["Alpha", "Bravo", "Charlie", "Delta"].map(label => createRow(label))

export const ListLabDemo = () => {
  const rows = new StateArray<Row | null>(createSeed())
  rows.reconciler = StateReconciler.IDENTITY

  const log = new StateArray<string>(["Initial rows loaded"])
  const hasEmpty = rows.to(items => items.some(item => item == null))

  const record = (message: string) => {
    log.set(entries => [message, ...entries].slice(0, 6))
  }

  const addRow = () => {
    const row = createRow(`Row ${nextId}`)
    rows.set([...rows.get(), row])
    record(`Added row #${row.id}`)
  }

  const reverse = () => {
    rows.set([...rows.get()].reverse())
    record("Reversed order")
  }

  const swapEnds = () => {
    const items = [...rows.get()]
    if (items.length < 2) return

    const first = items[0]
    items[0] = items[items.length - 1]
    items[items.length - 1] = first
    rows.set(items)
    record("Swapped first and last")
  }

  const clearRows = () => {
    rows.set([])
    record("Cleared rows")
  }

  const refillRows = () => {
    rows.set(createSeed())
    record("Refilled rows")
  }

  const addEmpty = () => {
    if (hasEmpty.get()) return

    rows.set([...rows.get(), null])
    record("Added empty slot")
  }

  return (
    <div className="demo-list-lab">
      <p className="demo-list-lab__hint">
        Type in a row, then reorder. Use Ctrl+Enter (Command+Enter on macOS) in a row to reverse without leaving the input.
      </p>

      <div className="demo-list-lab__toolbar">
        <button type="button" on={{ click: addRow }}>Add row</button>
        <button type="button" on={{ click: reverse }}>Reverse</button>
        <button type="button" on={{ click: swapEnds }}>Swap ends</button>
        <button type="button" on={{ click: clearRows }}>Clear</button>
        <button type="button" on={{ click: refillRows }}>Refill</button>
        <button type="button" disabled={hasEmpty} on={{ click: addEmpty }}>Add empty slot</button>
      </div>

      <ul
        className="demo-list-lab__rows"
        on={{
          keydown: event => {
            const isReverseShortcut = event.key === "Enter" && (event.ctrlKey || event.metaKey)
            if (isReverseShortcut === false) return

            event.preventDefault()
            reverse()
          },
        }}
      >
        {rows.map(row => row == null ? (
          <li className="demo-list-lab__row demo-list-lab__row--empty">
            <span>Empty slot</span>
          </li>
        ) : (
          <li className="demo-list-lab__row">
            <span className="demo-list-lab__id">#{row.id}</span>
            <input value={row.label} ariaLabel={`Row ${row.id} label`} placeholder="Row label" />
          </li>
        ))}
      </ul>

      <div className="demo-list-lab__log-panel">
        <h3>Operation log</h3>
        <ol className="demo-list-lab__log">
          {log.map(entry => <li>{entry}</li>)}
        </ol>
      </div>
    </div>
  )
}
