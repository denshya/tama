import { State, StateArray, StateReconciler } from "@denshya/reactive"
import type { Tama } from "@denshya/tama"

interface TaskRecord {
  readonly id: number
  readonly title: string
  readonly done: boolean
}

type SortOrder = "title-asc" | "title-desc" | "open-first" | "done-first"

const compare = (order: SortOrder) => (left: TaskRecord, right: TaskRecord) => {
  const byTitle = left.title.localeCompare(right.title)

  switch (order) {
    case "title-desc": return -byTitle
    case "open-first": return Number(left.done) - Number(right.done) || byTitle
    case "done-first": return Number(right.done) - Number(left.done) || byTitle
    default: return byTitle
  }
}

let nextId = 4

export function ListCrudDemo(this: Tama.Component) {
  const records = new StateArray<TaskRecord>([
    { id: 1, title: "Read the brief", done: true },
    { id: 2, title: "Wire the list", done: false },
    { id: 3, title: "Check the filter", done: false },
  ])
  const filter = new State("")
  const sort = new State<SortOrder>("title-asc")
  const selectedId = new State<number | null>(null)
  const draft = new State("")
  const editing = new State("")
  const notice = new State("")

  const matching = State.combine([records, filter, sort], (rows, query, order) => {
    const needle = query.trim().toLowerCase()
    const matched = needle === "" ? rows : rows.filter(row => row.title.toLowerCase().includes(needle))
    return [...matched].sort(compare(order))
  })

  const visible = StateArray.from<TaskRecord>(matching, this.disposal)
  visible.reconciler = StateReconciler.IDENTITY

  const total = records.to(rows => rows.length)
  const shown = matching.to(rows => rows.length)

  const select = (row: TaskRecord) => {
    selectedId.set(row.id)
    editing.set(row.title)
    notice.set("")
  }

  const add = (event: Event) => {
    event.preventDefault()
    const title = draft.get().trim()
    if (title === "") return

    records.push({ id: nextId++, title, done: false })
    draft.set("")
    notice.set("Added " + title)
  }

  const save = (event: Event) => {
    event.preventDefault()
    const id = selectedId.get()
    const title = editing.get().trim()
    if (id == null || title === "") return

    records.set(records.get().map(row => row.id === id ? { ...row, title } : row))
    notice.set("Updated " + title)
  }

  const toggle = (row: TaskRecord) => {
    records.set(records.get().map(item => item.id === row.id ? { ...item, done: !item.done } : item))
  }

  const remove = (row: TaskRecord) => {
    records.set(records.get().filter(item => item.id !== row.id))
    if (selectedId.get() === row.id) {
      selectedId.set(null)
      editing.set("")
    }
    notice.set("Deleted " + row.title)
  }

  return (
    <div className="demo-list-crud">
      <form className="demo-list-crud__new" on={{ submit: add }}>
        <input value={draft} placeholder="New task title" ariaLabel="New task title" />
        <button type="submit">Add</button>
      </form>

      <div className="demo-list-crud__tools">
        <label className="demo-field">
          <span>Filter</span>
          <input value={filter} placeholder="Filter by title" ariaLabel="Filter tasks" />
        </label>

        <label className="demo-field demo-list-crud__sort">
          <span>Sort</span>
          <select value={sort} ariaLabel="Sort tasks">
            <option value="title-asc">Title A to Z</option>
            <option value="title-desc">Title Z to A</option>
            <option value="open-first">Open first</option>
            <option value="done-first">Done first</option>
          </select>
        </label>
      </div>

      <ul className="demo-list-crud__list">
        {visible.map(row => (
          <li className={selectedId.to(id => {
            const classes = ["demo-list-crud__row"]
            if (row.done) classes.push("is-done")
            if (id === row.id) classes.push("is-selected")
            return classes.join(" ")
          })}>
            <input type="checkbox" checked={row.done} ariaLabel={`Mark ${row.title}`} on={{ change: () => toggle(row) }} />
            <button type="button" className="demo-list-crud__title" on={{ click: () => select(row) }}>{row.title}</button>
            <button type="button" ariaLabel={`Delete ${row.title}`} on={{ click: () => remove(row) }}>Delete</button>
          </li>
        ))}
      </ul>

      <p className="demo-list-crud__counts">Showing {shown} of {total}</p>

      <form className="demo-list-crud__edit" on={{ submit: save }}>
        <input value={editing} placeholder="Select a row to edit" ariaLabel="Selected task title" disabled={selectedId.to(id => id == null)} />
        <button type="submit" disabled={selectedId.to(id => id == null)}>Save</button>
      </form>

      <p className="demo-list-crud__notice" role="status">{notice}</p>
    </div>
  )
}
