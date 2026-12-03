import { State, StateArray, StateReconciler } from "@denshya/reactive"
import type { Tama } from "@denshya/tama"

const ROW_COUNT = 500
const TICK_MS = 500
const COLUMNS = ["Queries", "Reads", "Writes", "Cache", "Slow"] as const

const seed = (id: number, column: number) => 100 + (id * 37 + column * 53) % 900

class DbRow {
  readonly queries: State<number>
  readonly reads: State<number>
  readonly writes: State<number>
  readonly cache: State<number>
  readonly slow: State<number>
  readonly cells: State<number>[]

  constructor(readonly id: number, readonly name: string) {
    this.queries = new State(seed(id, 0))
    this.reads = new State(seed(id, 1))
    this.writes = new State(seed(id, 2))
    this.cache = new State(seed(id, 3))
    this.slow = new State(seed(id, 4))
    this.cells = [this.queries, this.reads, this.writes, this.cache, this.slow]
  }
}

const buildRows = () => Array.from({ length: ROW_COUNT }, (_, index) => {
  const id = index + 1
  return new DbRow(id, `table_${id}`)
})

export function DbmonDemo(this: Tama.Component) {
  const rows = new StateArray<DbRow>(buildRows())
  rows.reconciler = StateReconciler.IDENTITY

  const running = new State(false)
  const updates = new State(0)
  const elapsed = new State(0)
  const rowCount = rows.to(items => items.length)

  let timer: ReturnType<typeof setInterval> | null = null
  let startedAt = 0
  let tick = 0

  const advance = () => {
    const column = tick % COLUMNS.length
    tick++

    const items = rows.get()
    for (const row of items) {
      const cell = row.cells[column]
      const delta = Math.round((Math.random() - 0.5) * 60)
      cell.set(Math.max(0, cell.get() + delta))
    }

    updates.set(tick)
    elapsed.set(performance.now() - startedAt)
  }

  const stop = () => {
    if (timer != null) {
      clearInterval(timer)
      timer = null
    }

    running.set(false)
    if (startedAt !== 0) elapsed.set(performance.now() - startedAt)
  }

  const start = () => {
    if (timer != null) return

    tick = 0
    updates.set(0)
    elapsed.set(0)
    startedAt = performance.now()
    running.set(true)

    advance()
    timer = setInterval(advance, TICK_MS)
  }

  this.disposal.add(() => {
    if (timer == null) return

    clearInterval(timer)
    timer = null
  })

  start()

  return (
    <div className="demo-dbmon">
      <div className="demo-dbmon__toolbar">
        <button type="button" disabled={running} on={{ click: start }}>Start</button>
        <button type="button" disabled={running.to(value => value === false)} on={{ click: stop }}>Stop</button>

        <p className="demo-dbmon__stats">
          <span>Updates: <strong>{updates}</strong></span>
          <span>Rows: <strong>{rowCount.to(count => `${count}`)}</strong></span>
          <span>Elapsed: <strong>{elapsed.to(ms => `${(ms / 1000).toFixed(1)} s`)}</strong></span>
        </p>
      </div>

      <p className="demo-dbmon__note">
        Scaled docs version with 500 rows and a 500 ms tick. The full dbmon benchmark uses 10,000 rows.
      </p>

      <div className="demo-dbmon__head">
        <span>Table</span>
        {COLUMNS.map(column => <span>{column}</span>)}
      </div>

      <ol className="demo-dbmon__rows">
        {rows.map(row => (
          <li className="demo-dbmon__row">
            {[
              <span className="demo-dbmon__name">{row.name}</span>,
              ...row.cells.map(cell => <span className="demo-dbmon__cell">{cell}</span>),
            ]}
          </li>
        ))}
      </ol>
    </div>
  )
}
