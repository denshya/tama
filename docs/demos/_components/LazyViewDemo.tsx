import { State } from "@denshya/reactive"
import type { Tama } from "@denshya/tama"

type Phase = "idle" | "loading" | "ready" | "error"

const REPORT_MS = 900

function idleView() {
  return <p className="demo-lazy-view__note">No view loaded. Press Load to start a slow view.</p>
}

function errorView(message: string) {
  return (
    <div className="demo-lazy-view__error">
      <p>{message}</p>
      <p className="demo-lazy-view__note">The parent caught the rejection and replaced the view.</p>
    </div>
  )
}

async function SlowReport(this: Tama.Component, props: { fail: boolean, onReady: () => void }) {
  this.view.set(<p className="demo-lazy-view__note">Loading the report...</p>)

  const signal = this.disposal.signal
  await new Promise<void>(resolve => {
    const finish = () => {
      clearTimeout(timer)
      signal.removeEventListener("abort", finish)
      resolve()
    }

    const timer = setTimeout(finish, REPORT_MS)
    signal.addEventListener("abort", finish, { once: true })
  })

  if (signal.aborted) return null
  if (props.fail) throw new Error("The report service did not respond.")

  props.onReady()
  return <p className="demo-lazy-view__note">Report ready. 42 rows arrived from the async view.</p>
}

export function LazyViewDemo(this: Tama.Component) {
  const phase = new State<Phase>("idle")
  const content = new State<unknown>(idleView())
  let attempt = 0

  const load = (fail: boolean) => {
    const current = ++attempt
    phase.set("loading")
    content.set(
      <SlowReport
        fail={fail}
        onReady={() => {
          // A replaced view can resolve late. Only the latest attempt may report ready.
          if (current === attempt) phase.set("ready")
        }}
      />
    )
  }

  const reset = () => {
    attempt++
    phase.set("idle")
    content.set(idleView())
  }

  this.tree.catch(thrown => {
    attempt++
    phase.set("error")
    content.set(errorView(thrown instanceof Error ? thrown.message : "The view failed."))
  })

  return (
    <div className="demo-lazy-view">
      <div className="demo-lazy-view__toolbar">
        <button type="button" disabled={phase.to(value => value === "loading")} on={{ click: () => load(false) }}>
          Load
        </button>
        <button type="button" disabled={phase.to(value => value === "loading")} on={{ click: () => load(true) }}>
          Fail
        </button>
        <button type="button" disabled={phase.to(value => value === "loading" || value === "idle")} on={{ click: reset }}>
          Retry
        </button>
      </div>

      <p className={phase.to(value => `demo-lazy-view__phase demo-lazy-view__phase--${value}`)}>
        Phase: {phase}
      </p>

      <div className="demo-lazy-view__stage">{content}</div>
    </div>
  )
}
