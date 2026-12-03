import { State, StateArray, StateReconciler } from "@denshya/reactive"

type Filter = "all" | "active" | "completed"

const FILTERS = ["all", "active", "completed"] as const

class Todo {
  readonly done: State<boolean>
  readonly title: State<string>

  constructor(readonly id: number, title: string, done = false) {
    this.title = new State(title)
    this.done = new State(done)
  }
}

let nextId = 4

export const TodoMvcDemo = () => {
  const todos = new StateArray<Todo>([
    new Todo(1, "Read the list rendering guide", true),
    new Todo(2, "Build the TodoMVC demo", false),
    new Todo(3, "Try inline editing", false),
  ])
  todos.reconciler = StateReconciler.IDENTITY

  const newTitle = new State("")
  const filter = new State<Filter>("all")
  const editingId = new State<number | null>(null)
  const editDraft = new State("")
  const remaining = new State(todos.get().filter(todo => todo.done.get() === false).length)

  const total = todos.to(items => items.length)
  const allDone = State.combine([remaining, total], (remaining, total) => total > 0 && remaining === 0)
  const hasCompleted = State.combine([remaining, total], (remaining, total) => remaining < total)

  const recount = () => {
    remaining.set(todos.get().filter(todo => todo.done.get() === false).length)
  }

  const add = (event: Event) => {
    event.preventDefault()
    const title = newTitle.get().trim()
    if (title === "") return

    todos.push(new Todo(nextId++, title))
    newTitle.set("")
    recount()
  }

  const toggle = (todo: Todo) => {
    todo.done.set(!todo.done.get())
    recount()
  }

  const toggleAll = () => {
    const next = !allDone.get()
    for (const todo of todos.get()) todo.done.set(next)
    recount()
  }

  const remove = (todo: Todo) => {
    const index = todos.get().indexOf(todo)
    if (index === -1) return

    todos.splice(index, 1)
    if (editingId.get() === todo.id) editingId.set(null)
    recount()
  }

  const clearCompleted = () => {
    for (let index = todos.get().length - 1; index >= 0; index--) {
      const todo = todos.get()[index]
      if (todo.done.get() === false) continue

      todos.splice(index, 1)
      if (editingId.get() === todo.id) editingId.set(null)
    }
    recount()
  }

  const beginEdit = (todo: Todo, input: HTMLInputElement | null) => {
    editingId.set(todo.id)
    editDraft.set(todo.title.get())
    input?.focus()
    input?.select()
  }

  const commit = () => {
    const id = editingId.get()
    if (id == null) return

    editingId.set(null)
    const todo = todos.get().find(item => item.id === id)
    if (todo == null) return

    const title = editDraft.get().trim()
    if (title === "") {
      remove(todo)
      return
    }

    todo.title.set(title)
  }

  const cancel = () => {
    editingId.set(null)
    editDraft.set("")
  }

  const setFilter = (value: Filter) => {
    filter.set(value)
    cancel()
  }

  return (
    <div className={filter.to(value => `demo-todomvc demo-todomvc--${value}`)}>
      <form className="demo-todomvc__composer" on={{ submit: add }}>
        <input
          type="checkbox"
          className="demo-todomvc__toggle"
          checked={allDone}
          disabled={total.to(count => count === 0)}
          ariaLabel="Toggle all todos"
          on={{ change: toggleAll }}
        />
        <input className="demo-todomvc__new" value={newTitle} placeholder="What needs doing?" ariaLabel="New todo" />
        <button type="submit">Add</button>
      </form>

      <ul className="demo-todomvc__list">
        {todos.map(todo => {
          const editing = editingId.to(id => id === todo.id)
          let input: HTMLInputElement | null = null

          return (
            <li className={todo.done.to(done => done ? "demo-todomvc__item is-done" : "demo-todomvc__item")}>
              <input
                type="checkbox"
                checked={todo.done}
                ariaLabel={todo.title.to(title => `Toggle ${title}`)}
                on={{ change: () => toggle(todo) }}
              />

              <span className="demo-todomvc__title" hidden={editing} on={{ dblclick: () => beginEdit(todo, input) }}>{todo.title}</span>

              <input
                ref={node => { input = node }}
                className="demo-todomvc__edit"
                value={editDraft}
                hidden={editing.to(value => value === false)}
                ariaLabel="Edit todo"
                on={{
                  keydown: event => {
                    if (event.key === "Enter") commit()
                    else if (event.key === "Escape") cancel()
                  },
                  blur: commit,
                }}
              />

              <button
                type="button"
                className="demo-todomvc__delete"
                ariaLabel={todo.title.to(title => `Delete ${title}`)}
                on={{ click: () => remove(todo) }}
              >
                ×
              </button>
            </li>
          )
        })}
      </ul>

      <footer className="demo-todomvc__footer">
        <span>{remaining.to(count => `${count} ${count === 1 ? "item" : "items"} left`)}</span>

        <div className="demo-todomvc__filters" role="group" ariaLabel="Filter todos">
          {FILTERS.map(value => (
            <button
              type="button"
              className={filter.to(current => current === value ? "is-active" : "")}
              on={{ click: () => setFilter(value) }}
            >
              {value}
            </button>
          ))}
        </div>

        <button type="button" disabled={hasCompleted.to(value => value === false)} on={{ click: clearCompleted }}>
          Clear completed
        </button>
      </footer>

      <p className="demo-todomvc__empty" mounted={total.to(count => count === 0)}>
        No todos yet. Add one above.
      </p>
    </div>
  )
}
