import { State } from "@denshya/reactive"
import type { Tama } from "@denshya/tama"

const COALESCE_MS = 400
const INITIAL_TEXT = "Tama keeps the DOM alive. Edit this text, then undo."

export function UndoRedoDemo(this: Tama.Component) {
  const text = new State(INITIAL_TEXT)
  const history = new State<string[]>([INITIAL_TEXT])
  const index = new State(0)
  let lastEditAt = 0
  let editor: HTMLTextAreaElement | null = null

  const record = (value: string) => {
    const entries = history.get()
    const at = index.get()
    if (value === entries[at]) return

    const now = Date.now()
    const atEnd = at === entries.length - 1
    // The first snapshot is the baseline, so the first edit always appends.
    const merge = atEnd && at > 0 && now - lastEditAt < COALESCE_MS
    lastEditAt = now

    if (merge) {
      const next = [...entries]
      next[at] = value
      history.set(next)
      return
    }

    const next = [...entries.slice(0, at + 1), value]
    history.set(next)
    index.set(next.length - 1)
  }

  const undo = () => {
    const at = index.get()
    if (at === 0) return

    index.set(at - 1)
    text.set(history.get()[at - 1])
    lastEditAt = 0
  }

  const redo = () => {
    const entries = history.get()
    const at = index.get()
    if (at >= entries.length - 1) return

    index.set(at + 1)
    text.set(entries[at + 1])
    lastEditAt = 0
  }

  const onInput = (event: Event) => {
    record((event.target as HTMLTextAreaElement).value)
  }

  const onKeydown = (event: KeyboardEvent) => {
    if (event.target !== editor) return
    if (event.ctrlKey === false && event.metaKey === false) return
    if (event.key.toLowerCase() !== "z") return

    event.preventDefault()
    if (event.shiftKey) redo()
    else undo()
  }

  window.addEventListener("keydown", onKeydown, { signal: this.disposal.signal })

  const atStart = index.to(value => value === 0)
  const atEnd = State.combine([history, index], (entries, at) => at >= entries.length - 1)

  return (
    <div className="demo-undo-redo">
      <p className="demo-undo-redo__hint">
        Edits within 400 ms merge into one snapshot. Undo steps back one snapshot, not one key.
      </p>

      <textarea
        className="demo-undo-redo__editor"
        rows={5}
        value={text}
        placeholder="Type here"
        aria-label="History editor"
        ref={node => { editor = node }}
        on={{ input: onInput }}
      />

      <div className="demo-undo-redo__toolbar">
        <button type="button" disabled={atStart} on={{ click: undo }}>Undo</button>
        <button type="button" disabled={atEnd} on={{ click: redo }}>Redo</button>
      </div>

      <p className="demo-undo-redo__stats">
        <span>Snapshots <strong>{history.to(entries => entries.length)}</strong></span>
        <span>Index <strong>{index}</strong></span>
      </p>
    </div>
  )
}
