import { State } from "@denshya/reactive"
import { Tama } from "@denshya/tama"

let bodyRuns = 0

export function RunOnceProofDemo(this: Tama.Component) {
  bodyRuns += 1

  const count = new State(0)
  const mutations = new State(0)

  const observe = (node: HTMLDivElement | null) => {
    if (node == null) return

    const observer = new MutationObserver(records => {
      mutations.set(value => value + records.length)
    })

    let disposed = false
    this.disposal.add(() => {
      disposed = true
      observer.disconnect()
      // Start the next mount from zero so the readout always reports this mount.
      bodyRuns = 0
    })

    queueMicrotask(() => {
      if (disposed === false && node.isConnected) observer.observe(node, { subtree: true, childList: true, characterData: true })
    })
  }

  return (
    <div className="demo-run-once-proof">
      <p className="demo-run-once-proof__note">
        The body records one run. Clicks change the DOM beneath it, not the body.
      </p>
      <p className="demo-run-once-proof__note">
        Mutation totals count records. One write can touch more than one node.
      </p>

      <div className="demo-run-once-proof__grid">
        <div className="demo-run-once-proof__watch" ref={observe}>
          <span className="demo-run-once-proof__value">{count}</span>
          <div className="demo-run-once-proof__actions">
            <button type="button" on={{ click: () => count.set(value => value + 1) }}>+1</button>
            <button type="button" on={{ click: () => count.set(value => value + 10) }}>+10</button>
            <button type="button" on={{ click: () => count.set(0) }}>Reset</button>
          </div>
        </div>

        <div className="demo-run-once-proof__stats">
          <p className="demo-run-once-proof__stat">
            <span>Body runs</span>
            <strong>{bodyRuns}</strong>
          </p>
          <p className="demo-run-once-proof__stat">
            <span>DOM mutations</span>
            <strong>{mutations}</strong>
          </p>
        </div>
      </div>
    </div>
  )
}
