import { State, StateArray } from "@denshya/reactive"
import { Tama } from "@denshya/tama"

interface Todo {
  id: number
  text: string
  done: boolean
}

interface SavedState {
  version: number
  savedAt: string
  draft: string
  todos: Todo[]
}

const STORAGE_KEY = "tama.docs.demo.todomvc-drafts.v1"
const STORAGE_VERSION = 1
const SAVE_DELAY = 500

const starter = (): Todo[] => [
  { id: 1, text: "Draft the plan", done: true },
  { id: 2, text: "Reload the page", done: false },
]

function openStorage(): Storage | null {
  try {
    if (typeof window === "undefined") return null
    return window.localStorage
  } catch {
    return null
  }
}

function isTodo(value: unknown): value is Todo {
  if (value == null || typeof value !== "object") return false
  const todo = value as Partial<Todo>
  return typeof todo.id === "number" && typeof todo.text === "string" && typeof todo.done === "boolean"
}

function readSaved(storage: Storage | null): SavedState | null {
  if (storage == null) return null
  try {
    const raw = storage.getItem(STORAGE_KEY)
    if (raw == null) return null
    const data = JSON.parse(raw) as Partial<SavedState>
    if (data.version !== STORAGE_VERSION) return null
    if (typeof data.savedAt !== "string") return null
    if (Number.isNaN(Date.parse(data.savedAt))) return null
    if (typeof data.draft !== "string") return null
    if (Array.isArray(data.todos) === false) return null
    if (data.todos.every(isTodo) === false) return null
    return { version: STORAGE_VERSION, savedAt: data.savedAt, draft: data.draft, todos: data.todos }
  } catch {
    return null
  }
}

export function TodoMvcDraftsDemo(this: Tama.Component) {
  const storage = openStorage()
  const saved = readSaved(storage)
  const todos = new StateArray<Todo>(saved?.todos ?? starter())
  const draft = new State(saved?.draft ?? "")
  const savedAt = new State(saved == null ? "Not saved yet" : `Saved ${new Date(saved.savedAt).toLocaleString()}`)
  const status = new State(
    storage == null
      ? "Storage is blocked. The demo keeps changes in memory."
      : saved == null
        ? "No saved draft. Changes save after a short pause."
        : "Draft and list recovered from storage.",
  )
  let nextId = todos.get().reduce((max, todo) => Math.max(max, todo.id), 0) + 1
  let timer: ReturnType<typeof setTimeout> | null = null
  const cancelTimer = () => {
    if (timer == null) return
    clearTimeout(timer)
    timer = null
  }
  const save = () => {
    if (storage == null) return
    try {
      const now = new Date()
      const payload: SavedState = {
        version: STORAGE_VERSION,
        savedAt: now.toISOString(),
        draft: draft.get(),
        todos: todos.get(),
      }
      storage.setItem(STORAGE_KEY, JSON.stringify(payload))
      savedAt.set(`Saved ${now.toLocaleString()}`)
      status.set("Draft and list saved.")
    } catch {
      status.set("The browser refused the save. Changes stay in memory.")
    }
  }
  const schedule = () => {
    cancelTimer()
    status.set("Saving after a short pause...")
    timer = setTimeout(() => {
      timer = null
      if (this.disposal.signal.aborted) return
      save()
    }, SAVE_DELAY)
  }

  if (storage != null) {
    todos.subscribe(schedule, { signal: this.disposal.signal })
    draft.subscribe(schedule, { signal: this.disposal.signal })
  }
  this.disposal.add(cancelTimer)
  const add = (event: Event) => {
    event.preventDefault()
    const text = draft.get().trim()
    if (text === "") return
    todos.set([...todos.get(), { id: nextId++, text, done: false }])
    draft.set("")
  }

  const toggle = (todo: Todo) => {
    todos.set(todos.get().map(item => item.id === todo.id ? { ...item, done: !item.done } : item))
  }

  const remove = (todo: Todo) => {
    todos.set(todos.get().filter(item => item.id !== todo.id))
  }

  const clearCompleted = () => {
    if (todos.get().every(todo => todo.done === false)) return
    todos.set(todos.get().filter(todo => todo.done === false))
  }

  const clearStorage = () => {
    cancelTimer()
    if (storage != null) {
      try {
        storage.removeItem(STORAGE_KEY)
        status.set("Storage cleared. The list stays in memory until the next change.")
      } catch {
        status.set("The browser refused the clear.")
      }
    }
    savedAt.set("Not saved yet")
  }
  const remaining = todos.to(items => items.filter(todo => todo.done === false).length)
  const completed = todos.to(items => items.filter(todo => todo.done).length)

  return (
    <div className="demo-todomvc-drafts">
      <form className="demo-todomvc-drafts__new" on={{ submit: add }}>
        <input value={draft} placeholder="Draft a todo" ariaLabel="Draft todo" />
        <button type="submit">Add</button>
      </form>

      <div className="demo-todomvc-drafts__toolbar">
        <span className="demo-todomvc-drafts__saved">{savedAt}</span>
        <button type="button" on={{ click: clearStorage }}>Clear storage</button>
      </div>

      <ul className="demo-todomvc-drafts__list">
        {todos.map(todo => (
          <li className={todo.done ? "demo-todomvc-drafts__item is-done" : "demo-todomvc-drafts__item"}>
            <input type="checkbox" checked={todo.done} ariaLabel={`Toggle ${todo.text}`} on={{ change: () => toggle(todo) }} />
            <span className="demo-todomvc-drafts__text">{todo.text}</span>
            <button type="button" ariaLabel={`Delete ${todo.text}`} on={{ click: () => remove(todo) }}>×</button>
          </li>
        ))}
      </ul>

      <footer className="demo-todomvc-drafts__footer">
        <span>{remaining} left</span>
        <span>{completed} completed</span>
        <button type="button" disabled={completed.to(count => count === 0)} on={{ click: clearCompleted }}>
          Clear completed
        </button>
      </footer>

      <p className="demo-todomvc-drafts__status">{status}</p>
    </div>
  )
}
