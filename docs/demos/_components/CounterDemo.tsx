import { State } from "@denshya/reactive"

export function CounterDemo() {
  const count = new State(0)
  const label = count.to(value => value === 1 ? "click" : "clicks")

  return (
    <div className="demo-counter">
      <button type="button" on={{ click: () => count.set(value => value + 1) }}>
        Clicked {count} {label}
      </button>
      <button type="button" on={{ click: () => count.set(0) }}>
        Reset
      </button>
    </div>
  )
}
