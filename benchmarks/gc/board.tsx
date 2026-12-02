import { State, StateArray, StateReconciler } from "@denshya/reactive"
import { WebInflator } from "@denshya/tama"
import * as Internals from "@denshya/tama/internal"
import { ready, scenario } from "optimization/probe/client"

interface Card {
  key: string
  title: State<string>
  type: string
  assignee: string
  points: number
}

interface Column {
  title: string
  cards: StateArray<Card>
}

interface Board {
  name: string
  code: string
  columns: Column[]
}

const params = new URLSearchParams(location.search)
const BOARDS = Number(params.get("boards") ?? 4)
const COLUMNS = Number(params.get("columns") ?? 5)
const CARDS = Number(params.get("cards") ?? 30)
const TOUR = Number(params.get("tour") ?? 0)
const DEFER = params.get("defer") === "1"

const COLUMN_TITLES = ["Backlog", "Selected", "In progress", "In review", "Testing", "Done", "Released", "Archived"]
const TYPES = ["story", "bug", "task", "epic"]
const PEOPLE = ["AK", "BN", "CS", "DM", "EV", "FR", "GT"]
const WORDS = ["Update", "Repair", "Remove", "Measure", "Design", "Connect", "Review", "Release", "the", "list", "board", "probe", "column", "filter", "login", "report", "index", "cache"]

let serial = 0

function reconciled<T>(items: T[]): StateArray<T> {
  const array = new StateArray<T>(items)
  array.reconciler = StateReconciler.IDENTITY
  return array
}

function makeCard(code: string): Card {
  const id = ++serial
  const title = WORDS[id % 8] + " " + WORDS[8 + id % 2] + " " + WORDS[9 + id % 9] + " " + WORDS[9 + (id * 7) % 9]
  return { key: code + "-" + id, title: new State(title), type: TYPES[id % TYPES.length], assignee: PEOPLE[id % PEOPLE.length], points: 1 + id % 8 }
}

function makeBoard(index: number): Board {
  const code = "PRJ" + (index + 1)
  const columns: Column[] = []
  const count = COLUMNS - index % 2
  for (let column = 0; column < count; column++) {
    const cards: Card[] = []
    const size = Math.max(1, Math.round(CARDS * (0.5 + ((index + column * 3) % 5) / 5)))
    for (let card = 0; card < size; card++) cards.push(makeCard(code))
    columns.push({ title: COLUMN_TITLES[column % COLUMN_TITLES.length], cards: reconciled(cards) })
  }
  return { name: "Project " + (index + 1), code, columns }
}

function createApp() {
  const boards: Board[] = []
  for (let index = 0; index < BOARDS; index++) boards.push(makeBoard(index))

  const current = new State(0)
  const columns = reconciled(boards[0].columns)

  function go(index: number): void {
    if (index === current.get()) return
    current.set(index)
    columns.set(boards[index].columns)
  }

  function move(card: Card, from: Column): void {
    const list = columns.get()
    const to = list[(list.indexOf(from) + 1) % list.length]
    if (to === from) return
    from.cards.set(from.cards.get().filter(item => item !== card))
    to.cards.set([card, ...to.cards.get()])
  }

  function add(column: Column): void {
    column.cards.set([makeCard(boards[current.get()].code), ...column.cards.get()])
  }

  function cardView(card: Card, column: Column) {
    return (
      <article class="card">
        <p class="card-title">{card.title}</p>
        <footer class="card-meta">
          <span class={"type " + card.type}>{card.type}</span>
          <span class="key">{card.key}</span>
          <span class="points">{card.points}</span>
          <span class="avatar">{card.assignee}</span>
          <button type="button" class="move" title="Move to the next column" on={{ click: () => move(card, column) }}>→</button>
        </footer>
      </article>
    )
  }

  function columnView(column: Column) {
    return (
      <section class="column">
        <header class="column-header">
          <h2>{column.title}</h2>
          <span class="count">{column.cards.to(cards => cards.length)}</span>
          <button type="button" class="add" title="Add a card" on={{ click: () => add(column) }}>+</button>
        </header>
        <div class="cards">{column.cards.map(card => cardView(card, column))}</div>
      </section>
    )
  }

  function tab(board: Board, index: number) {
    return (
      <button type="button" class={current.to(active => active === index ? "tab active" : "tab")} on={{ click: () => go(index) }}>
        {board.name}
      </button>
    )
  }

  const view = (
    <div class="app">
      <nav class="tabs">{boards.map(tab)}</nav>
      <header class="board-header">
        <h1>{current.to(index => boards[index].name)}</h1>
        <span class="code">{current.to(index => boards[index].code)}</span>
      </header>
      <main class="board">{columns.map(columnView)}</main>
    </div>
  )

  return { boards, columns, current, go, move, add, view }
}

const inflator = new WebInflator
inflator.flags.deferRemoval = DEFER
inflator.flags.deferRelease = DEFER

performance.mark("data")
const app = createApp()
performance.mark("inflate")
const node = inflator.inflate(app.view) as Node
performance.mark("attach")
document.body.append(node)
performance.mark("done")

performance.measure("data", "data", "inflate")
performance.measure("inflate board", "inflate", "attach")
performance.measure("attach", "attach", "done")

function navigate(index: number): void {
  const label = "navigate to " + app.boards[index].name
  performance.mark(label)
  app.go(index)
  performance.measure(label, label)
}

function tour(step: number): void {
  if (step >= TOUR * app.boards.length) return
  navigate((step + 1) % app.boards.length)
  setTimeout(tour, 120, step + 1)
}

if (TOUR > 0) setTimeout(tour, 300, 0)

; (globalThis as { board?: unknown }).board = { ...app, go: navigate }

let apps: ReturnType<typeof createApp>[] = []

scenario("board.inflate", {
  prepare(count) {
    apps = []
    for (let index = 0; index < count; index++) apps.push(createApp())
  },
  run: index => inflator.inflate(apps[index].view),
  release() { apps = [] },
})

scenario(DEFER ? "board.navigate.deferred" : "board.navigate", {
  prepare() { app.go(0) },
  run: index => { app.go((index + 1) % app.boards.length) },
  release: Internals.flushReleases,
})

ready()
