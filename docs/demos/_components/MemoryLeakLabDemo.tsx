import { State, StateArray, StateReconciler } from "@denshya/reactive"
import { Tama } from "@denshya/tama"

interface MemoryInfo {
  readonly usedJSHeapSize: number
}

const readHeap = () => {
  if (typeof performance === "undefined") return "Not available"
  const memory = (performance as Performance & { memory?: MemoryInfo }).memory
  if (memory == null) return "Not available in this browser"
  return `${(memory.usedJSHeapSize / 1024 / 1024).toFixed(1)} MB`
}

class ResourceTracker {
  readonly mounts = new State(0)
  readonly unmounts = new State(0)
  readonly timers = new State(0)
  readonly listeners = new State(0)
  readonly subscriptions = new State(0)
  readonly beats = new State(0)
  readonly hits = new State(0)

  mounted() {
    this.mounts.set(value => value + 1)
    this.timers.set(value => value + 1)
    this.listeners.set(value => value + 1)
    this.subscriptions.set(value => value + 1)
  }

  unmounted() { this.unmounts.set(value => value + 1) }

  timerReleased() { this.timers.set(value => value - 1) }

  listenerReleased() { this.listeners.set(value => value - 1) }

  subscriptionReleased() { this.subscriptions.set(value => value - 1) }

  beat() { this.beats.set(value => value + 1) }

  click() { this.hits.set(value => value + 1) }
}

function LeakChild(this: Tama.Component, props: { id: number; tracker: ResourceTracker }) {
  const { id, tracker } = props
  const ticks = new State(0)
  const seen = new State(tracker.beats.get())

  const timer = setInterval(() => ticks.set(value => value + 1), 1000)
  const onDocumentClick = () => tracker.click()
  document.addEventListener("click", onDocumentClick)
  const subscription = tracker.beats.subscribe(value => seen.set(value))

  tracker.mounted()

  this.disposal.add(() => {
    clearInterval(timer)
    tracker.timerReleased()
  })
  this.disposal.add(() => {
    document.removeEventListener("click", onDocumentClick)
    tracker.listenerReleased()
  })
  this.disposal.add(() => {
    subscription.unsubscribe()
    tracker.subscriptionReleased()
  })
  this.disposal.add(() => tracker.unmounted())

  return (
    <div className="demo-memory-leak-lab__child">
      <span>Child #{id}</span>
      <span>ticks {ticks}</span>
      <span>beats {seen}</span>
    </div>
  )
}

export function MemoryLeakLabDemo(this: Tama.Component) {
  const tracker = new ResourceTracker()
  const children = new StateArray<number>([])
  children.reconciler = StateReconciler.IDENTITY
  const empty = children.to(items => items.length === 0)
  const busy = new State(false)
  const cannotUnmount = State.combine([busy, empty], (running, isEmpty) => running || isEmpty)
  const heap = new State(readHeap())
  let nextId = 1
  let cycleTimer: ReturnType<typeof setTimeout> | null = null
  const heartbeat = setInterval(() => tracker.beat(), 1000)
  const heapTimer = setInterval(() => heap.set(readHeap()), 2000)

  this.disposal.add(() => clearInterval(heartbeat))
  this.disposal.add(() => clearInterval(heapTimer))
  this.disposal.add(() => {
    if (cycleTimer != null) clearTimeout(cycleTimer)
  })

  const mount = () => {
    children.push(nextId++)
    heap.set(readHeap())
  }

  const unmount = () => {
    if (children.get().length === 0) return
    children.splice(children.get().length - 1, 1)
    heap.set(readHeap())
  }

  const runCycles = () => {
    if (busy.get()) return
    busy.set(true)
    let left = 10

    const schedule = (callback: () => void) => {
      cycleTimer = setTimeout(() => {
        cycleTimer = null
        callback()
      }, 80)
    }

    const step = () => {
      if (left === 0) {
        busy.set(false)
        heap.set(readHeap())
        return
      }

      mount()
      left -= 1
      schedule(() => {
        unmount()
        schedule(step)
      })
    }

    step()
  }

  return (
    <div className="demo-memory-leak-lab">
      <p className="demo-memory-leak-lab__note">
        Each child owns a timer, a document listener and a subscription. Every cleanup runs through this.disposal.
      </p>

      <div className="demo-memory-leak-lab__toolbar">
        <button type="button" disabled={busy} on={{ click: mount }}>Mount</button>
        <button type="button" disabled={cannotUnmount} on={{ click: unmount }}>Unmount</button>
        <button type="button" disabled={busy} on={{ click: runCycles }}>Run 10 cycles</button>
      </div>

      <div className="demo-memory-leak-lab__stats">
        <p className="demo-memory-leak-lab__stat"><span>Mounts</span><strong>{tracker.mounts}</strong></p>
        <p className="demo-memory-leak-lab__stat"><span>Unmounts</span><strong>{tracker.unmounts}</strong></p>
        <p className="demo-memory-leak-lab__stat"><span>Timers live</span><strong>{tracker.timers}</strong></p>
        <p className="demo-memory-leak-lab__stat"><span>Listeners live</span><strong>{tracker.listeners}</strong></p>
        <p className="demo-memory-leak-lab__stat"><span>Subscriptions live</span><strong>{tracker.subscriptions}</strong></p>
        <p className="demo-memory-leak-lab__stat"><span>Listener hits</span><strong>{tracker.hits}</strong></p>
        <p className="demo-memory-leak-lab__stat"><span>Heap used</span><strong>{heap}</strong></p>
      </div>

      <div className="demo-memory-leak-lab__children">
        {children.map(id => <LeakChild id={id} tracker={tracker} />)}
      </div>

      <p className="demo-memory-leak-lab__empty">
        {empty.to(value => value ? "No children mounted." : "")}
      </p>
    </div>
  )
}
