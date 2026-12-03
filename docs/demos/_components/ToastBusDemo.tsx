import { State } from "@denshya/reactive"
import { Tama } from "@denshya/tama"

type ToastKind = "success" | "warning" | "error"

interface Toast {
  readonly id: number
  readonly kind: ToastKind
  readonly message: string
}

interface ToastHooks {
  mount(toast: Toast): void
  unmount(toast: Toast): void
}

class ToastBus {
  readonly toasts = new State<Toast[]>([])
  private nextId = 1
  private readonly timers = new Map<number, number>()
  private readonly deadlines = new Map<number, number>()
  private readonly remaining = new Map<number, number>()

  constructor(private readonly hooks: ToastHooks, private readonly duration = 4000) { }

  create(kind: ToastKind, message: string) {
    const toast: Toast = { id: this.nextId++, kind, message }
    const next = [...this.toasts.get(), toast]

    while (next.length > 4) {
      const dropped = next.shift()
      if (dropped == null) break

      this.stop(dropped.id)
      this.remaining.delete(dropped.id)
      this.hooks.unmount(dropped)
    }

    this.toasts.set(next)
    this.hooks.mount(toast)
    this.start(toast.id)
  }

  dismiss(id: number) {
    const toast = this.toasts.get().find(item => item.id === id)
    if (toast == null) return

    this.stop(id)
    this.remaining.delete(id)
    this.toasts.set(this.toasts.get().filter(item => item.id !== id))
    this.hooks.unmount(toast)
  }

  pause(id: number) {
    const deadline = this.deadlines.get(id)
    if (deadline == null) return

    this.remaining.set(id, Math.max(0, deadline - Date.now()))
    this.stop(id)
  }

  resume(id: number) {
    const remaining = this.remaining.get(id)
    if (remaining == null) return

    this.start(id, remaining)
  }

  dispose() {
    for (const id of new Set([...this.timers.keys(), ...this.deadlines.keys()])) this.stop(id)
    this.remaining.clear()
    this.toasts.set([])
  }

  private start(id: number, delay = this.duration) {
    this.stop(id)
    this.deadlines.set(id, Date.now() + delay)
    this.remaining.delete(id)
    this.timers.set(id, window.setTimeout(() => this.dismiss(id), delay))
  }

  private stop(id: number) {
    const timer = this.timers.get(id)
    if (timer != null) window.clearTimeout(timer)

    this.timers.delete(id)
    this.deadlines.delete(id)
  }
}

export function ToastBusDemo(this: Tama.Component) {
  const rows = new Map<number, HTMLElement>()

  const host = this.inflator.inflate(
    <div className="demo-toast-bus__host" role="region" aria-live="polite" aria-label="Notifications" />
  ) as HTMLDivElement
  document.body.append(host)
  this.disposal.add(() => {
    rows.clear()
    host.remove()
  })

  const mount = (toast: Toast) => {
    const row = this.inflator.inflate(
      <div
        className={`demo-toast-bus__toast demo-toast-bus__toast--${toast.kind}`}
        on={{
          mouseenter: () => bus.pause(toast.id),
          mouseleave: () => bus.resume(toast.id),
        }}
      >
        <span className="demo-toast-bus__message">{toast.message}</span>
        <button
          type="button"
          className="demo-toast-bus__close"
          aria-label={`Dismiss ${toast.kind} toast`}
          on={{ click: () => bus.dismiss(toast.id) }}
        >
          ×
        </button>
      </div>
    ) as HTMLDivElement

    rows.set(toast.id, row)
    host.append(row)
  }

  const unmount = (toast: Toast) => {
    const row = rows.get(toast.id)
    if (row == null) return

    rows.delete(toast.id)
    row.remove()
  }

  const bus = new ToastBus({ mount, unmount })
  this.disposal.add(() => bus.dispose())

  return (
    <div className="demo-toast-bus">
      <p className="demo-toast-bus__hint">Each toast closes after four seconds. Hover a toast to pause its timer.</p>

      <div className="demo-toast-bus__actions">
        <button type="button" on={{ click: () => bus.create("success", "Changes saved") }}>Success</button>
        <button type="button" on={{ click: () => bus.create("warning", "Connection is slow") }}>Warning</button>
        <button type="button" on={{ click: () => bus.create("error", "Could not save changes") }}>Error</button>
      </div>

      <p className="demo-toast-bus__count">Active toasts: {bus.toasts.to(list => list.length)}</p>
    </div>
  )
}
