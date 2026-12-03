import { State } from "@denshya/reactive"
import { Tama } from "@denshya/tama"

const messageOf = (thrown: unknown) => thrown instanceof Error ? thrown.message : String(thrown)
const ABORTED = Symbol("aborted")

function wait(ms: number, signal: AbortSignal): Promise<typeof ABORTED | undefined> {
  return new Promise(resolve => {
    if (signal.aborted) {
      resolve(ABORTED)
      return
    }

    let timer: ReturnType<typeof setTimeout> | undefined
    const cancel = () => {
      if (timer != null) clearTimeout(timer)
      signal.removeEventListener("abort", cancel)
      resolve(ABORTED)
    }

    timer = setTimeout(() => {
      signal.removeEventListener("abort", cancel)
      resolve(undefined)
    }, ms)
    signal.addEventListener("abort", cancel, { once: true })
  })
}

const Loading = (props: { label: string }) => (
  <p className="demo-async-error-lab__loading">{props.label}</p>
)

async function RejectedAsync(this: Tama.Component, props: { attempt: number }) {
  this.view.set(<Loading label={`Async component loading, attempt ${props.attempt}`} />)

  const status = await wait(900, this.disposal.signal)
  if (status === ABORTED) return

  throw new Error(`Async component rejected on attempt ${props.attempt}`)
}

async function* RejectedGenerator(props: { attempt: number }) {
  yield <Loading label={`Async generator loading, attempt ${props.attempt}`} />

  await Promise.resolve()

  throw new Error(`Async generator rejected on attempt ${props.attempt}`)
}

async function SlowSuccess(this: Tama.Component) {
  this.view.set(<Loading label="Slow child loading for 1.5 s" />)

  const status = await wait(1500, this.disposal.signal)
  if (status === ABORTED) return

  return (
    <p className="demo-async-error-lab__ok">
      Slow child loaded. The rejected siblings did not stop it.
    </p>
  )
}

interface FailureSlotProps {
  readonly title: string
  readonly kind: "component" | "generator"
  readonly attempt: State<number>
}

function FailureSlot(this: Tama.Component, props: FailureSlotProps) {
  const child = (attempt: number) => props.kind === "component"
    ? <RejectedAsync attempt={attempt} />
    : <RejectedGenerator attempt={attempt} />

  const retry = () => {
    props.attempt.set(value => value + 1)
    this.view.set(child(props.attempt.get()))
  }

  this.tree.catch(thrown => {
    this.view.set(
      <section className="demo-async-error-lab__fallback" ariaLabel={`${props.title} fallback`}>
        <p><strong>{props.title}</strong> failed.</p>
        <p className="demo-async-error-lab__message">{messageOf(thrown)}</p>
        <button type="button" on={{ click: retry }}>Retry</button>
      </section>
    )
  })

  return child(props.attempt.get())
}

export function AsyncErrorLabDemo(this: Tama.Component) {
  const attempt = new State(0)
  const errors = new State(0)
  const lastError = new State("None yet")

  this.tree.catch(thrown => {
    errors.set(value => value + 1)
    lastError.set(messageOf(thrown))
  })

  return (
    <div className="demo-async-error-lab">
      <p className="demo-async-error-lab__note">
        The two failing children reject in separate slots. The slow child proves that a sibling keeps its own path.
      </p>

      <p className="demo-async-error-lab__status">
        <span>Errors observed: <strong>{errors}</strong></span>
        <span>Retries: <strong>{attempt}</strong></span>
      </p>

      <p className="demo-async-error-lab__last">Last error: {lastError}</p>

      <div className="demo-async-error-lab__grid">
        <FailureSlot title="Async component" kind="component" attempt={attempt} />
        <FailureSlot title="Async generator" kind="generator" attempt={attempt} />
        <SlowSuccess />
      </div>
    </div>
  )
}
