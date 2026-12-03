import { State, StateArray } from "@denshya/reactive"

interface Todo {
  id: number
  text: string
  done: boolean
}

const starter = (): Todo[] => [
  { id: 1, text: "Read the list guide", done: true },
  { id: 2, text: "Try undo and redo", done: false },
]

export function TodoMvcUndoDemo() {
  const todos = new StateArray<Todo>(starter())
  const draft = new State("")
  const editingId = new State<number | null>(null)
  const historyDepth = new State(0)
  const futureDepth = new State(0)
  const history: Todo[][] = []
  const drafts = new Map<number, State<string>>()
  let future: Todo[][] = []
  let nextId = 3
  const draftFor = (id: number) => {
    const value = drafts.get(id) ?? new State("")
    if (drafts.has(id) === false) drafts.set(id, value)
    return value
  }

  const copy = () => todos.get().map(todo => ({ ...todo }))

  const syncDepth = () => {
    historyDepth.set(history.length)
    futureDepth.set(future.length)
  }

  const record = () => {
    history.push(copy())
    future = []
    syncDepth()
  }

  const commit = (next: Todo[]) => {
    record()
    todos.set(next)
  }

  const cancelEdit = () => editingId.set(null)

  const add = (event: Event) => {
    event.preventDefault()
    const text = draft.get().trim()
    if (text === "") return

    commit([...todos.get(), { id: nextId++, text, done: false }])
    draft.set("")
  }

  const toggle = (todo: Todo) => {
    commit(todos.get().map(item => item.id === todo.id ? { ...item, done: !item.done } : item))
  }

  const remove = (todo: Todo) => {
    if (editingId.get() === todo.id) cancelEdit()
    drafts.delete(todo.id)
    commit(todos.get().filter(item => item.id !== todo.id))
  }

  const toggleAll = () => {
    const items = todos.get()
    if (items.length === 0) return

    const done = items.every(todo => todo.done) === false
    commit(items.map(todo => ({ ...todo, done })))
  }

  const clearCompleted = () => {
    if (todos.get().every(todo => todo.done === false)) return
    cancelEdit()
    commit(todos.get().filter(todo => todo.done === false))
  }

  const startEdit = (todo: Todo) => {
    draftFor(todo.id).set(todo.text)
    editingId.set(todo.id)
  }

  const saveEdit = () => {
    const id = editingId.get()
    if (id == null) return

    const current = todos.get().find(todo => todo.id === id)
    const text = draftFor(id).get().trim()
    cancelEdit()
    if (current == null || text === "" || text === current.text) return

    commit(todos.get().map(todo => todo.id === id ? { ...todo, text } : todo))
  }

  const undo = () => {
    const snapshot = history.pop()
    if (snapshot == null) return

    future.push(copy())
    cancelEdit()
    todos.set(snapshot)
    syncDepth()
  }

  const redo = () => {
    const snapshot = future.pop()
    if (snapshot == null) return

    history.push(copy())
    cancelEdit()
    todos.set(snapshot)
    syncDepth()
  }

  const remaining = todos.to(items => items.filter(todo => todo.done === false).length)
  const completed = todos.to(items => items.filter(todo => todo.done).length)

  const rowClass = (todo: Todo) => editingId.to(id => {
    const classes = ["demo-todomvc-undo__item"]
    if (todo.done) classes.push("is-done")
    if (id === todo.id) classes.push("is-editing")
    return classes.join(" ")
  })

  return (
    <div className="demo-todomvc-undo">
      <form className="demo-todomvc-undo__new" on={{ submit: add }}>
        <input value={draft} placeholder="What needs doing?" ariaLabel="New todo" />
        <button type="submit">Add</button>
      </form>

      <div className="demo-todomvc-undo__toolbar">
        <button type="button" disabled={historyDepth.to(depth => depth === 0)} on={{ click: undo }}>Undo</button>
        <button type="button" disabled={futureDepth.to(depth => depth === 0)} on={{ click: redo }}>Redo</button>
        <button type="button" on={{ click: toggleAll }}>Toggle all</button>
        <button type="button" disabled={completed.to(count => count === 0)} on={{ click: clearCompleted }}>
          Clear completed
        </button>
        <span className="demo-todomvc-undo__history">{historyDepth} undo / {futureDepth} redo</span>
      </div>

      <ul className="demo-todomvc-undo__list">
        {todos.map(todo => (
          <li className={rowClass(todo)}>
            <input type="checkbox" checked={todo.done} ariaLabel={`Toggle ${todo.text}`} on={{ change: () => toggle(todo) }} />
            <span className="demo-todomvc-undo__text">{todo.text}</span>
            <span className="demo-todomvc-undo__editor">
              <input
                value={draftFor(todo.id)}
                ariaLabel={`Edit ${todo.text}`}
                on={{
                  keydown: (event: KeyboardEvent) => {
                    if (event.key === "Enter") saveEdit()
                    if (event.key === "Escape") cancelEdit()
                  },
                }}
              />
              <button type="button" on={{ click: saveEdit }}>Save</button>
              <button type="button" on={{ click: cancelEdit }}>Cancel</button>
            </span>
            <span className="demo-todomvc-undo__view">
              <button type="button" on={{ click: () => startEdit(todo) }}>Edit</button>
              <button type="button" ariaLabel={`Delete ${todo.text}`} on={{ click: () => remove(todo) }}>×</button>
            </span>
          </li>
        ))}
      </ul>

      <footer className="demo-todomvc-undo__footer">
        <span>{remaining} left</span>
        <span>{completed} completed</span>
      </footer>
    </div>
  )
}
