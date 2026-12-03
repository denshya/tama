import { State } from "@denshya/reactive"

type Unsubscribe = { unsubscribe(): void } | (() => void) | void

interface CounterSource {
  get(): number
  subscribe(listener: (value: number) => void): Unsubscribe
}

interface CounterCardProps {
  title: string
  kind: string
  count: CounterSource
  add: (amount: number) => void
  reset: () => void
}

interface PlainCounter extends CounterSource {
  add(amount: number): void
  reset(): void
}

class ReduxCounter implements CounterSource {
  #value = 0
  readonly #listeners = new Set<(value: number) => void>()

  get(): number {
    return this.getState()
  }
  getState(): number {
    return this.#value
  }
  subscribe(listener: (value: number) => void) {
    this.#listeners.add(listener)
    return { unsubscribe: () => { this.#listeners.delete(listener) } }
  }
  dispatch(action: { type: "add", amount: number } | { type: "reset" }): void {
    if (action.type === "reset") this.#value = 0
    else this.#value += action.amount

    this.#emit()
  }

  #emit(): void {
    for (const listener of this.#listeners) listener(this.#value)
  }
}

class StreamCounter implements CounterSource {
  #value = 0
  readonly #listeners = new Set<(value: number) => void>()

  get(): number {
    return this.#value
  }
  subscribe(listener: (value: number) => void) {
    this.#listeners.add(listener)
    return () => { this.#listeners.delete(listener) }
  }
  next(amount: number): void {
    this.#value += amount
    this.#emit()
  }
  reset(): void {
    this.#value = 0
    this.#emit()
  }

  #emit(): void {
    for (const listener of this.#listeners) listener(this.#value)
  }
}

function createPlainCounter(): PlainCounter {
  let value = 0
  const listeners = new Set<(value: number) => void>()

  const emit = () => {
    for (const listener of listeners) listener(value)
  }

  return {
    get: () => value,
    subscribe(listener) {
      listeners.add(listener)
      return { unsubscribe: () => { listeners.delete(listener) } }
    },
    add(amount) {
      value += amount
      emit()
    },
    reset() {
      value = 0
      emit()
    },
  }
}

function CounterCard(props: CounterCardProps) {
  return (
    <article className="demo-any-observable__card">
      <h3>{props.title}</h3>
      <p className="demo-any-observable__kind">{props.kind}</p>
      <p className="demo-any-observable__value">{props.count}</p>
      <div className="demo-any-observable__actions">
        <button type="button" on={{ click: () => props.add(1) }}>+1</button>
        <button type="button" on={{ click: () => props.add(10) }}>+10</button>
        <button type="button" on={{ click: props.reset }}>Reset</button>
      </div>
    </article>
  )
}

export const AnyObservableDemo = () => {
  const state = new State(0)
  const redux = new ReduxCounter()
  const stream = new StreamCounter()
  const plain = createPlainCounter()

  return (
    <div className="demo-any-observable">
      <p className="demo-any-observable__note">
        Four sources, one binding shape: <code>{"{count}"}</code>. No adapter layer is used.
      </p>

      <div className="demo-any-observable__grid">
        <CounterCard
          title="State"
          kind="Reactive State"
          count={state}
          add={amount => state.set(value => value + amount)}
          reset={() => state.set(0)}
        />
        <CounterCard
          title="Store"
          kind="Redux-style store"
          count={redux}
          add={amount => redux.dispatch({ type: "add", amount })}
          reset={() => redux.dispatch({ type: "reset" })}
        />
        <CounterCard
          title="Stream"
          kind="RxJS-style stream"
          count={stream}
          add={amount => stream.next(amount)}
          reset={() => stream.reset()}
        />
        <CounterCard
          title="Object"
          kind="Plain object"
          count={plain}
          add={amount => plain.add(amount)}
          reset={() => plain.reset()}
        />
      </div>
    </div>
  )
}
