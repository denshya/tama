import { State } from "@denshya/reactive"
import { Mount } from "@denshya/tama"

interface CustomGuard<T> {
  valid(value: T): boolean
  get(): T
  subscribe(next: (value: T) => void): { unsubscribe: () => void }
}

const createMinimumGuard = (source: State<number>, minimum: number): CustomGuard<number> => ({
  valid: value => value >= minimum,
  get: () => source.get(),
  subscribe: next => source.subscribe(next),
})

export const GuardsLabDemo = () => {
  const visible = new State(true)
  const note = new State<string | null>("Ready to ship")
  const score = new State(0)

  const noteGuard = Mount.If(note)
  const emptyGuard = Mount.Unless(note)
  const scoreGuard = createMinimumGuard(score, 0)

  const noteText = note.to(value => value ?? "")
  const visibleStatus = visible.to(value => value ? "visible" : "hidden")
  const noteStatus = note.to(value => noteGuard.valid(value) ? "visible" : "hidden")
  const emptyStatus = note.to(value => emptyGuard.valid(value) ? "visible" : "hidden")
  const scoreStatus = score.to(value => scoreGuard.valid(value) ? "visible" : "hidden")

  const toggleNote = () => note.set(note.get() == null ? "Ready to ship" : null)

  return (
    <div className="demo-guards-lab">
      <p className="demo-guards-lab__note">
        Each card uses an observable guard. The snapshot below reads the same predicate at the current value.
      </p>

      <div className="demo-guards-lab__grid">
        <article className="demo-guards-lab__card">
          <header className="demo-guards-lab__head">
            <h3>mounted</h3>
          </header>
          <div className="demo-guards-lab__panel" mounted={visible}>
            <p>The panel follows a boolean state.</p>
          </div>
          <div className="demo-guards-lab__actions">
            <button type="button" on={{ click: () => visible.set(!visible.get()) }}>
              {visible.to(value => value ? "Hide panel" : "Show panel")}
            </button>
          </div>
        </article>

        <article className="demo-guards-lab__card">
          <header className="demo-guards-lab__head">
            <h3>Mount.If(note)</h3>
          </header>
          <div className="demo-guards-lab__panel">
            <p mounted={noteGuard}>{noteText}</p>
          </div>
          <div className="demo-guards-lab__actions">
            <button type="button" on={{ click: toggleNote }}>
              {note.to(value => value == null ? "Add note" : "Clear note")}
            </button>
          </div>
        </article>

        <article className="demo-guards-lab__card">
          <header className="demo-guards-lab__head">
            <h3>Mount.Unless(note)</h3>
          </header>
          <div className="demo-guards-lab__panel">
            <p mounted={emptyGuard}>No note. This hint appears while the note is empty.</p>
          </div>
          <p className="demo-guards-lab__hint">This guard is the inverse of Mount.If. Both read the same note.</p>
        </article>

        <article className="demo-guards-lab__card">
          <header className="demo-guards-lab__head">
            <h3>Custom guard</h3>
          </header>
          <p className="demo-guards-lab__score">{score}</p>
          <div className="demo-guards-lab__panel">
            <p mounted={scoreGuard}>The score is zero or more.</p>
          </div>
          <div className="demo-guards-lab__actions">
            <button type="button" on={{ click: () => score.set(value => value - 1) }}>Decrease</button>
            <button type="button" on={{ click: () => score.set(value => value + 1) }}>Increase</button>
            <button type="button" on={{ click: () => score.set(0) }}>Reset</button>
          </div>
        </article>
      </div>

      <dl className="demo-guards-lab__snapshot">
        <div>
          <dt>mounted</dt>
          <dd>{visibleStatus}</dd>
        </div>
        <div>
          <dt>Mount.If</dt>
          <dd>{noteStatus}</dd>
        </div>
        <div>
          <dt>Mount.Unless</dt>
          <dd>{emptyStatus}</dd>
        </div>
        <div>
          <dt>custom</dt>
          <dd>{scoreStatus}</dd>
        </div>
      </dl>
    </div>
  )
}
