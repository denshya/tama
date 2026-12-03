import { State } from "@denshya/reactive"
import type { Tama } from "@denshya/tama"

const pad = (value: number) => String(value).padStart(2, "0")

const formatClock = (date: Date) => {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

const formatElapsed = (milliseconds: number) => {
  const total = Math.floor(milliseconds / 1000)
  return `${pad(Math.floor(total / 60))}:${pad(total % 60)}`
}

function Clock(this: Tama.Component, props: { label: string }) {
  const now = new State(new Date())
  const frozen = new State(false)

  const timer = setInterval(() => {
    if (frozen.get() === false) now.set(new Date())
  }, 1_000)
  this.disposal.add(() => clearInterval(timer))

  return (
    <div className="demo-clock-timer__clock">
      <span className="demo-clock-timer__label">{props.label}</span>
      <span className="demo-clock-timer__time">{now.to(formatClock)}</span>
      <button type="button" on={{ click: () => frozen.set(value => !value) }}>
        {frozen.to(value => value ? "Resume" : "Freeze")}
      </button>
    </div>
  )
}

export function ClockTimerDemo(this: Tama.Component) {
  const elapsed = new State(0)
  const running = new State(false)
  let startedAt = 0

  const timer = setInterval(() => {
    if (running.get()) elapsed.set(Date.now() - startedAt)
  }, 250)
  this.disposal.add(() => clearInterval(timer))

  const start = () => {
    if (running.get()) return
    startedAt = Date.now() - elapsed.get()
    running.set(true)
  }

  const pause = () => {
    if (running.get() === false) return
    elapsed.set(Date.now() - startedAt)
    running.set(false)
  }

  const reset = () => {
    running.set(false)
    elapsed.set(0)
  }

  return (
    <div className="demo-clock-timer">
      <div className="demo-clock-timer__clocks">
        <Clock label="Clock A" />
        <Clock label="Clock B" />
      </div>

      <div className="demo-clock-timer__timer">
        <span className="demo-clock-timer__label">Elapsed</span>
        <span className="demo-clock-timer__elapsed">{elapsed.to(formatElapsed)}</span>
        <div className="demo-clock-timer__actions">
          <button type="button" disabled={running} on={{ click: start }}>Start</button>
          <button type="button" disabled={running.to(value => value === false)} on={{ click: pause }}>Pause</button>
          <button type="button" on={{ click: reset }}>Reset</button>
        </div>
      </div>
    </div>
  )
}
