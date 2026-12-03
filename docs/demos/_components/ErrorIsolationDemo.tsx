import { State, StateArray } from "@denshya/reactive"
import { Tama } from "@denshya/tama"

function BrokenOnInflate(): unknown {
  throw new Error("Sync child failed during inflation")
}

async function BrokenLater(): Promise<unknown> {
  await new Promise(resolve => setTimeout(resolve, 300))
  throw new Error("Async child rejected after inflation")
}

const messageOf = (thrown: unknown) => thrown instanceof Error ? thrown.message : String(thrown)

export function ErrorIsolationDemo(this: Tama.Component) {
  const log = new StateArray<string>([])
  const empty = log.to(entries => entries.length === 0)
  const probe = new State(0)
  const probeClicks = new State(0)
  const safeRuns = new State(0)
  const verdict = State.combine([probeClicks, safeRuns], (clicks, safe) => {
    if (clicks === 0) return "Click the probe to dispatch."
    return clicks === safe ? "The safe subscriber ran on every dispatch." : "The safe subscriber was skipped."
  })

  const syncHost = { current: null as HTMLDivElement | null }
  const asyncHost = { current: null as HTMLDivElement | null }
  let probeArmed = false

  this.tree.catch(thrown => log.push(messageOf(thrown)))

  const armProbe = () => {
    if (probeArmed) return
    probeArmed = true
    this.disposal.add(probe.subscribe(() => { throw new Error("Throwing probe subscriber") }))
    this.disposal.add(probe.subscribe(() => safeRuns.set(value => value + 1)))
  }

  // The inflator reports the throw through the tree and returns an empty group.
  const mountSync = () => {
    const view = this.inflator.inflate(<BrokenOnInflate />)
    syncHost.current?.replaceChildren(view as Node)
  }

  const mountAsync = () => {
    const view = this.inflator.inflate(<BrokenLater />)
    asyncHost.current?.replaceChildren(view as Node)
  }

  const runProbe = () => {
    armProbe()
    probeClicks.set(value => value + 1)
    try {
      probe.set(value => value + 1)
    } catch (thrown) {
      log.push(messageOf(thrown))
    }
  }

  return (
    <div className="demo-error-isolation">
      <div className="demo-error-isolation__grid">
        <section className="demo-error-isolation__card">
          <h3>Sync inflation</h3>
          <p>A child throws while the inflator builds it.</p>
          <button type="button" on={{ click: mountSync }}>Inflate sync child</button>
          <div className="demo-error-isolation__slot" ref={syncHost} />
          <p className="demo-error-isolation__hint">Sibling text stays.</p>
        </section>

        <section className="demo-error-isolation__card">
          <h3>Async rejection</h3>
          <p>The child returns a rejected promise.</p>
          <button type="button" on={{ click: mountAsync }}>Inflate async child</button>
          <div className="demo-error-isolation__slot" ref={asyncHost} />
          <p className="demo-error-isolation__hint">Sibling text stays.</p>
        </section>

        <section className="demo-error-isolation__card">
          <h3>Subscriber probe</h3>
          <p>One subscriber throws. The next one still runs.</p>
          <button type="button" on={{ click: runProbe }}>Dispatch probe</button>
          <p className="demo-error-isolation__verdict">{verdict}</p>
          <p>Dispatches {probeClicks} / safe runs {safeRuns}</p>
        </section>
      </div>

      <div className="demo-error-isolation__log">
        <div className="demo-error-isolation__actions">
          <h3>Error log</h3>
          <button type="button" on={{ click: () => log.set([]) }}>Clear</button>
        </div>
        <p className="demo-error-isolation__empty" mounted={empty}>No errors yet.</p>
        <ol>{log.map(message => <li>{message}</li>)}</ol>
      </div>
    </div>
  )
}
