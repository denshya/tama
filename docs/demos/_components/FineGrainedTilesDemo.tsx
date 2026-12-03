import { State } from "@denshya/reactive"
import type { Tama } from "@denshya/tama"

const TILE_COUNT = 1000
const TICK_MS = 80
const INDEX_WIDTH = 4

class Tile {
  readonly value: State<number>

  constructor(readonly index: number, value: number) {
    this.value = new State(value)
  }
}

const createTiles = () => Array.from({ length: TILE_COUNT }, (_, index) => new Tile(index, index % 10))
const formatIndex = (index: number) => String(index).padStart(INDEX_WIDTH, "0")

export function FineGrainedTilesDemo(this: Tama.Component) {
  const tiles = createTiles()
  const updates = new State(0)
  const mutations = new State(0)
  const active = new State("none")
  const running = new State(false)

  let timer: ReturnType<typeof setInterval> | null = null

  const clearTimer = () => {
    if (timer == null) return
    clearInterval(timer)
    timer = null
  }

  const tick = () => {
    const tile = tiles[Math.floor(Math.random() * tiles.length)]
    tile.value.set(value => (value + 1) % 100)
    updates.set(value => value + 1)
    active.set(`#${formatIndex(tile.index + 1)}`)
  }

  const start = () => {
    if (timer != null) return
    running.set(true)
    tick()
    timer = setInterval(tick, TICK_MS)
  }

  const stop = () => {
    clearTimer()
    running.set(false)
  }

  const observe = (node: HTMLDivElement | null) => {
    if (node == null) return

    const observer = new MutationObserver(records => {
      mutations.set(value => value + records.length)
    })

    // Start after mount, so the initial 1,000 tiles are not counted as updates.
    queueMicrotask(() => {
      if (this.disposal.signal.aborted) return
      if (node.isConnected) observer.observe(node, { subtree: true, childList: true, characterData: true })
    })

    this.disposal.add(() => {
      observer.disconnect()
      clearTimer()
    })
  }

  return (
    <div className="demo-fine-grained-tiles">
      <p className="demo-fine-grained-tiles__note">
        One write updates one tile. The observer counts the DOM work under the grid, and the counters sit outside it.
      </p>

      <div className="demo-fine-grained-tiles__toolbar">
        <button type="button" disabled={running} on={{ click: start }}>Start</button>
        <button type="button" disabled={running.to(value => !value)} on={{ click: stop }}>Stop</button>
      </div>

      <div className="demo-fine-grained-tiles__stats">
        <p className="demo-fine-grained-tiles__stat"><span>Updates</span><strong>{updates}</strong></p>
        <p className="demo-fine-grained-tiles__stat"><span>DOM mutations</span><strong>{mutations}</strong></p>
        <p className="demo-fine-grained-tiles__stat"><span>Active tile</span><strong>{active}</strong></p>
      </div>

      <div className="demo-fine-grained-tiles__grid" ref={observe} aria-hidden={true}>
        {tiles.map(tile => (
          <span className="demo-fine-grained-tiles__tile">
            <span className="demo-fine-grained-tiles__id">{formatIndex(tile.index + 1)}</span>
            <span className="demo-fine-grained-tiles__value">{tile.value}</span>
          </span>
        ))}
      </div>
    </div>
  )
}
