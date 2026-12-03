import { State } from "@denshya/reactive"
import type { Tama } from "@denshya/tama"

type SearchResult =
  | { readonly kind: "idle" }
  | { readonly kind: "loading", readonly query: string }
  | { readonly kind: "results", readonly query: string, readonly items: readonly string[] }
  | { readonly kind: "empty", readonly query: string }
  | { readonly kind: "error", readonly query: string, readonly message: string }

const CATALOG = [
  "State and signals",
  "StateArray list rendering",
  "Derived values with State.combine",
  "Tree context",
  "Event delegation",
  "Forms and two-way binding",
  "Timer cleanup with disposal",
  "Async views",
  "Refs and DOM access",
  "Theme context",
  "Table sorting",
  "File upload previews",
]

const DEBOUNCE_MS = 300
const REQUEST_MS = 500

export function SearchDebounceDemo(this: Tama.Component) {
  const query = new State("")
  const failNext = new State(false)
  const result = new State<SearchResult>({ kind: "idle" })

  let debounceTimer: ReturnType<typeof setTimeout> | null = null
  let requestTimer: ReturnType<typeof setTimeout> | null = null
  let requestId = 0

  const clearTimers = () => {
    if (debounceTimer != null) clearTimeout(debounceTimer)
    if (requestTimer != null) clearTimeout(requestTimer)
    debounceTimer = null
    requestTimer = null
  }

  const finish = (text: string, id: number) => {
    requestTimer = null
    if (id !== requestId) return

    if (failNext.get()) {
      failNext.set(false)
      result.set({ kind: "error", query: text, message: "Search failed. Try again." })
      return
    }

    const items = CATALOG.filter(item => item.toLowerCase().includes(text.toLowerCase()))
    result.set(items.length === 0
      ? { kind: "empty", query: text }
      : { kind: "results", query: text, items })
  }

  const run = (text: string, id: number) => {
    if (id !== requestId) return

    result.set({ kind: "loading", query: text })
    requestTimer = setTimeout(() => finish(text, id), REQUEST_MS)
  }

  const schedule = (text: string) => {
    clearTimers()
    requestId++
    const next = text.trim()
    if (next === "") {
      result.set({ kind: "idle" })
      return
    }

    const id = requestId
    debounceTimer = setTimeout(() => {
      debounceTimer = null
      run(next, id)
    }, DEBOUNCE_MS)
  }

  const onInput = (event: Event) => {
    schedule((event.target as HTMLInputElement).value)
  }

  this.disposal.add(() => {
    clearTimers()
    requestId++
  })

  return (
    <div className="demo-search-debounce">
      <div className="demo-search-debounce__bar">
        <label className="demo-field">
          <span>Search</span>
          <input type="search" value={query} placeholder="Try state, list or theme" ariaLabel="Search" on={{ input: onInput }} />
        </label>

        <label className="demo-search-debounce__fail">
          <input type="checkbox" checked={failNext} on={{ change: event => failNext.set((event.target as HTMLInputElement).checked) }} />
          Fail next search
        </label>
      </div>

      <div className="demo-search-debounce__panel" aria-live="polite">
        {result.to(current => {
          switch (current.kind) {
            case "idle":
              return <p>Type a query. The demo waits {DEBOUNCE_MS} ms after the last key.</p>
            case "loading":
              return <p>Searching for "{current.query}"...</p>
            case "empty":
              return <p>No matches for "{current.query}".</p>
            case "error":
              return <p className="demo-search-debounce__error">{current.message} Query: "{current.query}".</p>
            case "results":
              return (
                <div>
                  <p>{current.items.length} {current.items.length === 1 ? "result" : "results"} for "{current.query}"</p>
                  <ul className="demo-search-debounce__results">
                    {current.items.map(item => <li>{item}</li>)}
                  </ul>
                </div>
              )
          }
        })}
      </div>
    </div>
  )
}
