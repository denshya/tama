import { State, StateArray } from "@denshya/reactive"
import type { Tama } from "@denshya/tama"

interface Row {
  readonly name: string
  readonly role: string
  readonly score: number
}

type SortKey = "name" | "role" | "score"

const COLUMNS = [
  { key: "name", label: "Name" },
  { key: "role", label: "Role" },
  { key: "score", label: "Score" },
] as const

const PAGE_SIZE = 3

const initialRows: Row[] = [
  { name: "Ada Lovelace", role: "Engineer", score: 92 },
  { name: "Grace Hopper", role: "Engineer", score: 96 },
  { name: "Alan Turing", role: "Researcher", score: 88 },
  { name: "Katherine Johnson", role: "Analyst", score: 95 },
  { name: "Linus Torvalds", role: "Maintainer", score: 78 },
  { name: "Margaret Hamilton", role: "Lead", score: 99 },
  { name: "Barbara Liskov", role: "Researcher", score: 91 },
]

export function TableDemo(this: Tama.Component) {
  const rows = new State<Row[]>(initialRows)
  const filter = new State("")
  const sortKey = new State<SortKey>("name")
  const sortDir = new State<1 | -1>(1)
  const page = new State(0)

  const filtered = State.combine([rows, filter], (list, query) => {
    const needle = query.trim().toLowerCase()
    if (needle === "") return list

    return list.filter(row => row.name.toLowerCase().includes(needle) || row.role.toLowerCase().includes(needle))
  })

  const sorted = State.combine([filtered, sortKey, sortDir], (list, key, direction) => {
    return [...list].sort((left, right) => {
      const a = left[key]
      const b = right[key]
      if (typeof a === "number" && typeof b === "number") return (a - b) * direction
      return String(a).localeCompare(String(b)) * direction
    })
  })

  const pageCount = sorted.to(list => Math.max(1, Math.ceil(list.length / PAGE_SIZE)))
  const currentPage = State.combine([page, pageCount], (value, count) => Math.min(value, count - 1))
  const visible = State.combine([sorted, currentPage], (list, value) => list.slice(value * PAGE_SIZE, value * PAGE_SIZE + PAGE_SIZE))
  const pageRows = StateArray.from<Row>(visible, this.disposal)
  const canPrev = currentPage.to(value => value > 0)
  const canNext = State.combine([currentPage, pageCount], (value, count) => value < count - 1)

  const ariaSort = (key: SortKey) => State.combine([sortKey, sortDir], (active, direction) => {
    if (active !== key) return "none"
    return direction === 1 ? "ascending" : "descending"
  })

  const sortMark = (key: SortKey) => State.combine([sortKey, sortDir], (active, direction) => {
    if (active !== key) return ""
    return direction === 1 ? "↑" : "↓"
  })

  const toggleSort = (key: SortKey) => {
    if (sortKey.get() === key) {
      const nextDirection: 1 | -1 = sortDir.get() === 1 ? -1 : 1
      sortDir.set(nextDirection)
    } else {
      sortKey.set(key)
      sortDir.set(1)
    }
    page.set(0)
  }

  return (
    <div className="demo-table">
      <label className="demo-field demo-table__filter">
        <span>Filter</span>
        <input value={filter} placeholder="Filter by name or role" ariaLabel="Filter rows" on={{ input: () => page.set(0) }} />
      </label>

      <div className="demo-table__wrap">
        <table>
          <thead>
            <tr>
              {COLUMNS.map(column => (
                <th scope="col" aria-sort={ariaSort(column.key)}>
                  <button type="button" ariaLabel={`Sort by ${column.label}`} on={{ click: () => toggleSort(column.key) }}>
                    {column.label}<span className="demo-table__marker">{sortMark(column.key)}</span>
                  </button>
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {pageRows.map(row => (
              <tr>
                <td>{row.name}</td>
                <td>{row.role}</td>
                <td>{row.score}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {sorted.to(list => list.length === 0 ? <p className="demo-table__empty">No rows match the filter.</p> : null)}

      <footer className="demo-table__footer">
        <span>Page {currentPage.to(value => value + 1)} of {pageCount}</span>
        <div className="demo-table__pager">
          <button type="button" disabled={canPrev} on={{ click: () => page.set(currentPage.get() - 1) }}>Previous</button>
          <button type="button" disabled={canNext} on={{ click: () => page.set(currentPage.get() + 1) }}>Next</button>
        </div>
      </footer>
    </div>
  )
}
