import { Tama } from "@denshya/tama"

class RawValue<T> {
  #value: T
  readonly #listeners = new Set<(value: T) => void>()

  constructor(value: T) {
    this.#value = value
  }

  get(): T {
    return this.#value
  }

  set(value: T): void {
    if (Object.is(value, this.#value)) return

    this.#value = value
    for (const listener of this.#listeners) listener(value)
  }

  subscribe(listener: (value: T) => void): () => void {
    this.#listeners.add(listener)
    return () => { this.#listeners.delete(listener) }
  }

  get size(): number {
    return this.#listeners.size
  }
}

class RawCounter extends RawValue<number> {
  readonly listeners = new RawValue(0)

  override subscribe(listener: (value: number) => void): () => void {
    const detach = super.subscribe(listener)
    this.listeners.set(this.size)

    return () => {
      detach()
      this.listeners.set(this.size)
    }
  }
}

export function RawObservableDemo(this: Tama.Component) {
  const counter = new RawCounter(0)
  const probeHits = new RawValue(0)
  const detached = new RawValue(false)

  const detachProbe = counter.subscribe(() => {
    probeHits.set(probeHits.get() + 1)
  })
  this.disposal.add(detachProbe)

  const detach = () => {
    detachProbe()
    detached.set(true)
  }

  return (
    <div className="demo-raw-observable">
      <p className="demo-raw-observable__note">
        The counter exposes <code>get</code>, <code>subscribe</code> and <code>set</code>. It imports no reactive package.
      </p>

      <div className="demo-raw-observable__readout">
        <span className="demo-raw-observable__value">{counter}</span>
        <span className="demo-raw-observable__label">listeners: {counter.listeners}</span>
      </div>

      <div className="demo-raw-observable__actions">
        <button type="button" on={{ click: () => counter.set(counter.get() + 1) }}>Increment</button>
        <button type="button" on={{ click: () => counter.set(0) }}>Reset</button>
        <button type="button" disabled={detached} on={{ click: detach }}>Detach probe</button>
      </div>

      <p className="demo-raw-observable__probe">
        Probe received {probeHits} updates.
        <span mounted={detached}> Detached.</span>
      </p>
    </div>
  )
}
