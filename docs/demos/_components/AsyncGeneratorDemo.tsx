import { State } from "@denshya/reactive"
import { Tama } from "@denshya/tama"

type Mode = "success" | "fail"
type Phase = "idle" | "loading" | "done" | "error"

function wait(signal: AbortSignal, ms: number): Promise<void> {
  if (signal.aborted) return Promise.resolve()

  return new Promise(resolve => {
    let timer = 0
    const finish = () => {
      clearTimeout(timer)
      signal.removeEventListener("abort", finish)
      resolve()
    }
    timer = window.setTimeout(finish, ms)
    signal.addEventListener("abort", finish, { once: true })
  })
}

async function* ResultView(props: { mode: Mode, signal: AbortSignal, finish: () => void }) {
  yield <p className="demo-async-generator__loading">Loading...</p>

  await wait(props.signal, 700)
  if (props.signal.aborted) return

  if (props.mode === "fail") throw new Error("The fake request rejected.")

  props.finish()

  return (
    <div className="demo-async-generator__result">
      <strong>Loaded</strong>
      <p>Three records arrived from the fake source.</p>
    </div>
  )
}

export function AsyncGeneratorDemo(this: Tama.Component) {
  const phase = new State<Phase>("idle")
  const failure = new State("")
  const status = phase.to(value => {
    if (value === "loading") return "Loading"
    if (value === "done") return "Loaded"
    if (value === "error") return "Rejected"
    return "Idle"
  })

  let slot: HTMLDivElement | null = null
  let activeView: ChildNode | null = null
  let activeRun: AbortController | null = null

  const clear = () => {
    activeRun?.abort()
    activeRun = null
    activeView?.remove()
    activeView = null
    slot?.replaceChildren()
  }

  const start = (mode: Mode) => {
    const target = slot
    if (phase.get() === "loading" || target == null) return

    clear()
    phase.set("loading")
    failure.set("")

    const controller = new AbortController
    activeRun = controller

    const view = this.inflator.inflate(
      <ResultView mode={mode} signal={controller.signal} finish={() => {
        if (controller.signal.aborted) return
        phase.set("done")
      }} />,
    )

    if (view instanceof Node === false) {
      clear()
      failure.set("The async view did not produce a node.")
      phase.set("error")
      return
    }

    activeView = view as ChildNode
    target.replaceChildren(view)
  }

  const reset = () => {
    clear()
    phase.set("idle")
    failure.set("")
  }

  this.tree.catch(thrown => {
    if (phase.get() !== "loading") return
    failure.set(thrown instanceof Error ? thrown.message : String(thrown))
    clear()
    phase.set("error")
  })

  this.disposal.add(clear)

  const bindSlot = (node: HTMLDivElement | null) => {
    slot = node
  }

  const busy = phase.to(value => value === "loading")

  return (
    <div className="demo-async-generator">
      <p className="demo-async-generator__note">
        The generator yields a loading view, then returns data or rejects.
      </p>

      <div className="demo-async-generator__actions">
        <button type="button" disabled={busy} on={{ click: () => start("success") }}>Start</button>
        <button type="button" disabled={busy} on={{ click: () => start("fail") }}>Fail</button>
        <button type="button" on={{ click: reset }}>Reset</button>
      </div>

      <div className="demo-async-generator__panel">
        <p className="demo-async-generator__hint" mounted={phase.is("idle")}>Press Start or Fail.</p>
        <div ref={bindSlot} />
        <div className="demo-async-generator__error" role="alert" mounted={phase.is("error")}>
          <strong>Async view failed</strong>
          <p>{failure}</p>
        </div>
      </div>

      <p className="demo-async-generator__status">Status: {status}</p>
    </div>
  )
}
