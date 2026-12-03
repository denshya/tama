import { State, StateArray } from "@denshya/reactive"
import { Tama } from "@denshya/tama"

const ROW_COUNT = 10_000
const ROW_HEIGHT = 28
const OVERSCAN = 4
const DEFAULT_HEIGHT = 320

function makeRows(start: number, end: number) {
  const items: JSX.Element[] = []

  for (let index = start; index < end; index++) {
    items.push(
      <div
        className="demo-virtual-list__row"
        style={{ top: `${index * ROW_HEIGHT}px`, height: `${ROW_HEIGHT}px` }}
      >
        <span className="demo-virtual-list__index">{index + 1}</span>
        <span>Row {index + 1}</span>
      </div>
    )
  }

  return items
}

export function VirtualListDemo(this: Tama.Component) {
  const scrollTop = new State(0)
  const viewportHeight = new State(DEFAULT_HEIGHT)

  const range = State.combine([scrollTop, viewportHeight], (top, height) => {
    const first = Math.floor(top / ROW_HEIGHT)
    const visible = Math.ceil(height / ROW_HEIGHT)

    return {
      start: Math.max(0, first - OVERSCAN),
      end: Math.min(ROW_COUNT, first + visible + OVERSCAN),
    }
  })

  const rows = new StateArray<JSX.Element>(makeRows(range.get().start, range.get().end))
  this.disposal.add(range.subscribe(({ start, end }) => rows.set(makeRows(start, end))))

  const rendered = range.to(({ start, end }) => end - start)
  const windowLabel = range.to(({ start, end }) => `${start + 1}-${end}`)

  const measure = (node: HTMLDivElement | null) => {
    if (node == null) return

    queueMicrotask(() => {
      if (node.isConnected === false || this.disposal.signal.aborted) return

      const observer = new ResizeObserver(() => {
        const height = node.clientHeight
        if (height !== viewportHeight.get()) viewportHeight.set(height)
      })
      observer.observe(node)

      const onScroll = () => {
        const next = Math.floor(node.scrollTop / ROW_HEIGHT) * ROW_HEIGHT
        if (next !== scrollTop.get()) scrollTop.set(next)
      }

      node.addEventListener("scroll", onScroll, { passive: true })

      this.disposal.add(() => {
        observer.disconnect()
        node.removeEventListener("scroll", onScroll)
      })
    })
  }

  return (
    <div className="demo-virtual-list">
      <p className="demo-virtual-list__stats">
        {ROW_COUNT.toLocaleString()} rows, <strong>{rendered}</strong> rendered, window {windowLabel}
      </p>

      <div className="demo-virtual-list__viewport" ref={measure} tabIndex={0} ariaLabel="Virtualized rows">
        <div
          className="demo-virtual-list__spacer"
          style={{ height: `${ROW_COUNT * ROW_HEIGHT}px` }}
        >
          {rows}
        </div>
      </div>
    </div>
  )
}
