import { State } from "@denshya/reactive"
import { Tama, WebInflator } from "@denshya/tama"

const RESOURCES = ["interval", "pointermove", "animation", "socket"] as const

class ResourceLedger {
  readonly counts = new State<Record<string, number>>({})
  readonly live = this.counts.to(counts => Object.values(counts).reduce((total, count) => total + count, 0))

  start(name: string) {
    const counts = this.counts.get()
    this.counts.set({ ...counts, [name]: (counts[name] ?? 0) + 1 })
  }

  stop(name: string) {
    const counts = this.counts.get()
    this.counts.set({ ...counts, [name]: Math.max((counts[name] ?? 0) - 1, 0) })
  }
}

function ResourceChild(this: Tama.Component, props: { active: State<boolean>, ledger: ResourceLedger }) {
  const ticks = new State(0)
  const pointer = new State("waiting")
  const frames = new State(0)
  const messages = new State(0)

  let interval: ReturnType<typeof setInterval> | null = null
  let socket: { close(): void } | null = null
  let animation = 0
  let animating = false
  let pointerBound = false

  const onPointer = (event: PointerEvent) => {
    pointer.set(`${Math.round(event.clientX)}, ${Math.round(event.clientY)}`)
  }

  const startInterval = () => {
    if (interval != null) return
    interval = setInterval(() => ticks.set(value => value + 1), 1000)
    props.ledger.start("interval")
  }
  const stopInterval = () => {
    if (interval == null) return
    clearInterval(interval)
    interval = null
    props.ledger.stop("interval")
  }

  const startPointer = () => {
    if (pointerBound) return
    document.addEventListener("pointermove", onPointer)
    pointerBound = true
    props.ledger.start("pointermove")
  }
  const stopPointer = () => {
    if (!pointerBound) return
    document.removeEventListener("pointermove", onPointer)
    pointerBound = false
    props.ledger.stop("pointermove")
  }

  const startAnimation = () => {
    if (animating) return
    animating = true
    const loop = () => {
      frames.set(value => value + 1)
      animation = requestAnimationFrame(loop)
    }
    animation = requestAnimationFrame(loop)
    props.ledger.start("animation")
  }
  const stopAnimation = () => {
    if (!animating) return
    animating = false
    cancelAnimationFrame(animation)
    animation = 0
    props.ledger.stop("animation")
  }

  const startSocket = () => {
    if (socket != null) return
    const timer = setInterval(() => messages.set(value => value + 1), 700)
    socket = { close() { clearInterval(timer) } }
    props.ledger.start("socket")
  }
  const stopSocket = () => {
    if (socket == null) return
    const current = socket
    socket = null
    current.close()
    props.ledger.stop("socket")
  }

  const startAll = () => {
    startInterval()
    startPointer()
    startAnimation()
    startSocket()
  }
  const stopAll = () => {
    stopInterval()
    stopPointer()
    stopAnimation()
    stopSocket()
  }

  this.disposal.add(stopInterval)
  this.disposal.add(stopPointer)
  this.disposal.add(stopAnimation)
  this.disposal.add(stopSocket)
  this.disposal.add(props.active.subscribe(value => value ? startAll() : stopAll()))
  if (props.active.get()) startAll()

  return (
    <div className="demo-disposal-lab__child">
      <p>Interval ticks {ticks}</p>
      <p>Pointer {pointer}</p>
      <p>Frame count {frames}</p>
      <p>Socket messages {messages}</p>
    </div>
  )
}

const releaseView = (value: unknown): void => {
  if (value instanceof Node) {
    WebInflator.dispose(value)
    for (const child of Array.from(value.childNodes)) releaseView(child)
    if (typeof (value as ChildNode).remove === "function") (value as ChildNode).remove()
    return
  }
  if (value != null && typeof value === "object") WebInflator.dispose(value)
}

export function DisposalLabDemo(this: Tama.Component) {
  const mounted = new State(false)
  const ledger = new ResourceLedger()
  let slot: HTMLDivElement | null = null
  let child: unknown = null

  const unmountChild = () => {
    if (child != null) releaseView(child)
    child = null
    slot?.replaceChildren()
  }

  const toggle = () => {
    if (mounted.get()) {
      mounted.set(false)
      unmountChild()
      return
    }

    mounted.set(true)
    if (slot == null) return

    child = this.inflator.inflate(<ResourceChild active={mounted} ledger={ledger} />)
    slot.replaceChildren(child as Node)
  }

  this.disposal.add(unmountChild)

  return (
    <div className="demo-disposal-lab">
      <div className="demo-disposal-lab__toolbar">
        <button type="button" on={{ click: toggle }}>
          {mounted.to(value => value ? "Unmount child" : "Mount child")}
        </button>
        <span>Live resources {ledger.live}</span>
      </div>

      <div className="demo-disposal-lab__slot" ref={node => { slot = node }} />

      <ul className="demo-disposal-lab__ledger">
        {RESOURCES.map(name => {
          const count = ledger.counts.to(counts => counts[name] ?? 0)
          return (
            <li className={count.to(value => value > 0 ? "demo-disposal-lab__row demo-disposal-lab__row--live" : "demo-disposal-lab__row")}>
              <span>{name}</span>
              <span>{count}</span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
