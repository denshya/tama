import { State, StateArray } from "@denshya/reactive"
import { Tama } from "@denshya/tama"

const messageOf = (thrown: unknown) => thrown instanceof Error ? thrown.message : String(thrown)

export function SubscriberErrorLabDemo(this: Tama.Component) {
  const value = new State(0)
  const safeValue = new State(0)
  const error = new State("None")
  const attached = new State(true)
  const log = new StateArray<string>(["No update yet"])

  let run: string[] = []

  const throwing = value.subscribe(next => {
    run.push("throwing")
    throw new Error(`Throwing subscriber rejected update ${next}`)
  })

  const safe = value.subscribe(next => {
    run.push("safe")
    safeValue.set(next)
  })

  this.disposal.add(throwing)
  this.disposal.add(safe)

  const record = (message: string) => {
    log.set([message, ...log.get()].slice(0, 6))
  }

  const dispatch = () => {
    run = []
    try {
      value.set(current => current + 1)
    } catch (thrown) {
      error.set(messageOf(thrown))
    } finally {
      const order = run.length === 0 ? "none" : run.join(" then ")
      record(`Update ${value.get()}: ${order}`)
      run = []
    }
  }

  const detach = () => {
    throwing.unsubscribe()
    attached.set(false)
    error.set("None")
    record(`Detached the throwing subscriber at update ${value.get()}`)
  }

  return (
    <div className="demo-subscriber-error-lab">
      <p className="demo-subscriber-error-lab__note">
        The throwing subscriber runs first. The safe subscriber still runs in the same dispatch, then the setter call reports the error.
      </p>

      <div className="demo-subscriber-error-lab__toolbar">
        <button type="button" on={{ click: dispatch }}>Dispatch update</button>
        <button type="button" disabled={attached.to(value => !value)} on={{ click: detach }}>
          Detach throwing
        </button>
      </div>

      <div className="demo-subscriber-error-lab__grid">
        <section className="demo-subscriber-error-lab__card">
          <h3>Subscribers</h3>
          <p className="demo-subscriber-error-lab__row">
            <span>Throwing</span>
            <strong>{attached.to(value => value ? "attached" : "detached")}</strong>
          </p>
          <p className="demo-subscriber-error-lab__row">
            <span>Safe value</span>
            <strong>{safeValue}</strong>
          </p>
          <p className="demo-subscriber-error-lab__row">
            <span>Source value</span>
            <strong>{value}</strong>
          </p>
        </section>

        <section className="demo-subscriber-error-lab__card">
          <h3>Caught by the handler</h3>
          <p className="demo-subscriber-error-lab__error">{error}</p>
        </section>
      </div>

      <section className="demo-subscriber-error-lab__log-panel">
        <h3>Run log</h3>
        <ol className="demo-subscriber-error-lab__log">
          {log.map(entry => <li>{entry}</li>)}
        </ol>
      </section>
    </div>
  )
}
