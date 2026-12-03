import { State } from "@denshya/reactive"
import type { Tama } from "@denshya/tama"

const MIN_DURATION = 1
const MAX_DURATION = 60
const TICK_MS = 100

function parseDuration(text: string) {
  const value = Number(text)
  if (Number.isFinite(value) === false) return MIN_DURATION

  return Math.round(Math.min(MAX_DURATION, Math.max(MIN_DURATION, value)))
}

export function TimerDemo(this: Tama.Component) {
  const durationText = new State("10")
  const duration = durationText.to(parseDuration)
  const elapsed = new State(0)
  const running = new State(false)
  const progress = State.combine([elapsed, duration], (done, total) => Math.min(done / total, 1))

  let last = 0
  let interval: ReturnType<typeof setInterval> | null = null

  const stop = () => {
    running.set(false)
    if (interval === null) return

    clearInterval(interval)
    interval = null
  }

  const tick = () => {
    if (running.get() === false) return

    const now = performance.now()
    const delta = (now - last) / 1000
    last = now

    const limit = duration.get()
    const next = elapsed.get() + delta
    if (next >= limit) {
      elapsed.set(limit)
      stop()
      return
    }

    elapsed.set(next)
  }

  const start = () => {
    if (running.get()) return

    last = performance.now()
    running.set(true)
    interval = setInterval(tick, TICK_MS)
  }

  const reset = () => {
    stop()
    elapsed.set(0)
  }

  const normalizeDuration = () => durationText.set(String(parseDuration(durationText.get())))

  this.disposal.add(stop)
  this.disposal.add(duration.subscribe(limit => {
    if (limit > elapsed.get()) start()
    else stop()
  }))

  return (
    <div className="demo-7guis-timer">
      <div className="demo-7guis-timer__readout">
        <span className="demo-7guis-timer__elapsed">{elapsed.to(value => value.toFixed(1))}s</span>
        <span className="demo-7guis-timer__status">{running.to(value => value ? "Running" : "Paused")}</span>
      </div>

      <div className="demo-7guis-timer__track" role="progressbar" ariaLabel="Elapsed time">
        <div
          className="demo-7guis-timer__fill"
          style={{ width: progress.to(value => `${(value * 100).toFixed(1)}%`) }}
        />
      </div>

      <div className="demo-field">
        <span>Duration in seconds</span>
        <div className="demo-7guis-timer__duration">
          <input
            type="range"
            min={String(MIN_DURATION)}
            max={String(MAX_DURATION)}
            step="1"
            value={durationText}
            on={{ change: normalizeDuration }}
            ariaLabel="Duration"
          />
          <input
            type="number"
            min={String(MIN_DURATION)}
            max={String(MAX_DURATION)}
            step="1"
            value={durationText}
            on={{ change: normalizeDuration }}
            ariaLabel="Duration in seconds"
          />
        </div>
      </div>

      <div className="demo-7guis-timer__actions">
        <button type="button" on={{ click: reset }}>Reset</button>
        <span className="demo-7guis-timer__hint">Change the duration to start the timer.</span>
      </div>
    </div>
  )
}
