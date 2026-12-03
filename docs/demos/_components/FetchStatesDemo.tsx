import { State, StateFSM } from "@denshya/reactive"
import { Tama } from "@denshya/tama"

type FetchStatus = "idle" | "loading" | "success" | "error"

export function FetchStatesDemo(this: Tama.Component) {
  const phase = new State<FetchStatus>("idle")
  const status = StateFSM.from(phase, this.disposal)
  const data = new State("")
  const error = new State("")
  const log = new State("Ready")

  let timer: number | null = null
  let cancelRequest: (() => void) | null = null

  const stop = () => {
    if (timer != null) window.clearTimeout(timer)
    timer = null
    cancelRequest?.()
  }

  this.disposal.add(stop)

  const append = (entry: string) => {
    const lines = [...log.get().split("\n"), entry]
    log.set(lines.slice(-6).join("\n"))
  }

  const transitions: readonly FetchStatus[] = ["idle", "loading", "success", "error"]
  for (const transition of transitions) {
    this.disposal.add(status.when(transition).subscribe(() => append(transition)))
  }

  const request = (shouldFail: boolean) => new Promise<string | null>((resolve, reject) => {
    stop()

    const cancel = () => {
      if (cancelRequest !== cancel) return

      cancelRequest = null
      if (timer != null) window.clearTimeout(timer)
      timer = null
      resolve(null)
    }
    const finish = () => {
      if (cancelRequest !== cancel) return

      cancelRequest = null
      timer = null
      if (shouldFail) reject(new Error("Request failed with status 500"))
      else resolve("42 records")
    }

    timer = window.setTimeout(finish, 650)
    cancelRequest = cancel
  })

  const run = async (shouldFail: boolean) => {
    if (phase.get() === "loading") return

    data.set("")
    error.set("")
    phase.set("loading")

    try {
      const result = await request(shouldFail)
      if (this.disposal.signal.aborted || result == null) return

      data.set(result)
      phase.set("success")
    } catch (thrown) {
      if (this.disposal.signal.aborted) return

      error.set(thrown instanceof Error ? thrown.message : "Request failed")
      phase.set("error")
    }
  }

  const load = () => { void run(false) }
  const fail = () => { void run(true) }

  const reset = () => {
    stop()
    data.set("")
    error.set("")
    phase.set("idle")
  }

  return (
    <div className="demo-fetch-states">
      <div className="demo-fetch-states__actions">
        <button type="button" disabled={status.to(value => value === "loading")} on={{ click: load }}>Load</button>
        <button type="button" disabled={status.to(value => value === "loading")} on={{ click: fail }}>Fail</button>
        <button type="button" disabled={status.to(value => value === "idle")} on={{ click: reset }}>Reset</button>
      </div>

      <p className="demo-fetch-states__status">Status: <strong>{status}</strong></p>

      <div className="demo-fetch-states__body">
        <p mounted={status.to(value => value === "idle")}>No request yet.</p>
        <p mounted={status.to(value => value === "loading")}>Loading records...</p>
        <p mounted={status.to(value => value === "success")}>Loaded {data}.</p>
        <p mounted={status.to(value => value === "error")} role="alert">{error}</p>
      </div>

      <pre className="demo-fetch-states__log" aria-label="Status log">{log}</pre>
    </div>
  )
}
