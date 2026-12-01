import { State, StateArray } from "@denshya/reactive"

type Filter = "all" | "active" | "done"

class Todo {
  readonly done: State<boolean>

  constructor(readonly id: number, readonly text: string, done = false) {
    this.done = new State(done)
  }
}

let nextId = 3

export function TodoDemo() {
  const todos = new StateArray<Todo>([
    new Todo(1, "Read the Tama guide", true),
    new Todo(2, "Build the counter demo", false),
  ])
  const draft = new State("")
  const filter = new State<Filter>("all")
  const remaining = new State(1)
  const completed = new State(1)
  const draftInput = draft.readonly

  const recount = () => {
    const items = todos.get()
    const left = items.filter(todo => !todo.done.get()).length
    remaining.set(left)
    completed.set(items.length - left)
  }

  const add = (event: Event) => {
    event.preventDefault()
    const text = draft.get().trim()
    if (text === "") return

    todos.push(new Todo(nextId++, text))
    draft.set("")
    recount()
  }

  const toggle = (todo: Todo) => {
    todo.done.set(!todo.done.get())
    recount()
  }

  const remove = (todo: Todo) => {
    const index = todos.get().indexOf(todo)
    if (index === -1) return

    todos.splice(index, 1)
    recount()
  }

  const clearCompleted = () => {
    for (let index = todos.get().length - 1; index >= 0; index--) {
      if (todos.get()[index].done.get()) todos.splice(index, 1)
    }
    recount()
  }

  return (
    <div className={filter.to(value => `demo-todo demo-todo--${value}`)}>
      <form className="demo-todo__new" on={{ submit: add }}>
        <input value={draftInput} placeholder="What needs doing?" ariaLabel="New todo" on={{ input: event => draft.set((event.target as HTMLInputElement).value) }} />
        <button type="submit">Add</button>
      </form>

      <div className="demo-todo__filters" role="group" ariaLabel="Filter todos">
        {(["all", "active", "done"] as const).map(value => (
          <button
            type="button"
            className={filter.to(current => current === value ? "is-active" : "")}
            on={{ click: () => filter.set(value) }}
          >
            {value}
          </button>
        ))}
      </div>

      <ul className="demo-todo__list">
        {todos.map(todo => (
          <li className={todo.done.to(done => done ? "demo-todo__item is-done" : "demo-todo__item")}>
            <label>
              <input type="checkbox" checked={todo.done} on={{ change: () => toggle(todo) }} />
              <span className="demo-todo__text">{todo.text}</span>
            </label>
            <button type="button" ariaLabel={`Delete ${todo.text}`} on={{ click: () => remove(todo) }}>×</button>
          </li>
        ))}
      </ul>

      <footer className="demo-todo__footer">
        <span>{remaining} left</span>
        <span>{completed} completed</span>
        <button type="button" disabled={completed.to(count => count === 0)} on={{ click: clearCompleted }}>
          Clear completed
        </button>
      </footer>
    </div>
  )
}
