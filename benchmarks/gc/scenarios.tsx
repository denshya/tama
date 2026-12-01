import { State, StateArray, StateReconciler } from "@denshya/reactive"
import { WebInflator } from "@denshya/tama"
import { ready, scenario } from "optimization/probe/client"

const inflator = new WebInflator
const host = document.createElement("div")
document.body.append(host)

const noop = () => { }

function staticTree(index: number) {
  return (
    <section class="card" id="card" data-index="static">
      <header class="card-header">
        <h3 class="card-title">Title</h3>
        <span class="badge">new</span>
      </header>
      <div class="card-body">
        <p class="lead">Lead paragraph</p>
        <ul class="list">
          <li class="item">One</li>
          <li class="item">Two</li>
          <li class="item">Three</li>
          <li class="item">Four</li>
        </ul>
        <a href="/more" class="link" title="More">More</a>
      </div>
      <footer class="card-footer">
        <button type="button" class="primary">Accept</button>
        <button type="button" class="secondary">Decline</button>
      </footer>
    </section>
  )
}

function element(tag: string, className: string, parent: Node | null, text: string | null): HTMLElement {
  const node = document.createElement(tag)
  node.className = className
  if (text !== null) node.textContent = text
  if (parent !== null) parent.appendChild(node)
  return node
}

function staticFloor(): HTMLElement {
  const section = element("section", "card", null, null)
  section.id = "card"
  section.setAttribute("data-index", "static")
  const header = element("header", "card-header", section, null)
  element("h3", "card-title", header, "Title")
  element("span", "badge", header, "new")
  const body = element("div", "card-body", section, null)
  element("p", "lead", body, "Lead paragraph")
  const list = element("ul", "list", body, null)
  element("li", "item", list, "One")
  element("li", "item", list, "Two")
  element("li", "item", list, "Three")
  element("li", "item", list, "Four")
  const link = element("a", "link", body, "More") as HTMLAnchorElement
  link.href = "/more"
  link.title = "More"
  const footer = element("footer", "card-footer", section, null)
  const accept = element("button", "primary", footer, "Accept") as HTMLButtonElement
  accept.type = "button"
  const decline = element("button", "secondary", footer, "Decline") as HTMLButtonElement
  decline.type = "button"
  return section
}

let trees: JSX.Element[] = []

scenario("mount.static", {
  prepare(count) {
    trees = []
    for (let index = 0; index < count; index++) trees.push(staticTree(index))
  },
  run: index => inflator.inflate(trees[index]),
  release() { trees = [] },
})

scenario("mount.static.floor", {
  run: () => staticFloor(),
})

interface Model {
  count: State<number>
  label: State<string>
  className: State<string>
  width: State<string>
}

function model(): Model {
  return { count: new State(0), label: new State("alpha"), className: new State("row"), width: new State("10px") }
}

function boundTree(data: Model) {
  return (
    <article class={data.className} data-label={data.label}>
      <h4 class="title">{data.label}</h4>
      <span class="count">{data.count}</span>
      <div class="bar" style={{ width: data.width }} />
      <button type="button" on={{ click: noop }}>Add</button>
    </article>
  )
}

function boundFloor(data: Model): HTMLElement {
  const article = document.createElement("article")
  data.className.subscribe(value => { article.className = value })
  article.className = data.className.get()
  data.label.subscribe(value => { article.setAttribute("data-label", value) })
  article.setAttribute("data-label", data.label.get())
  const title = element("h4", "title", article, data.label.get())
  data.label.subscribe(value => { title.textContent = value })
  const count = element("span", "count", article, data.count.get() as never)
  data.count.subscribe(value => { count.textContent = value as never })
  const bar = element("div", "bar", article, null)
  bar.style.width = data.width.get()
  data.width.subscribe(value => { bar.style.width = value })
  const button = element("button", "", article, "Add") as HTMLButtonElement
  button.type = "button"
  button.addEventListener("click", noop)
  return article
}

let models: Model[] = []

scenario("mount.bound", {
  prepare(count) {
    models = []
    trees = []
    for (let index = 0; index < count; index++) {
      const data = model()
      models.push(data)
      trees.push(boundTree(data))
    }
  },
  run: index => inflator.inflate(trees[index]),
  release() { trees = []; models = [] },
})

scenario("mount.bound.floor", {
  prepare(count) {
    models = []
    for (let index = 0; index < count; index++) models.push(model())
  },
  run: index => boundFloor(models[index]),
  release() { models = [] },
})

function Counter(this: unknown, props: { data: Model }) {
  return (
    <div class="counter">
      <span class="count">{props.data.count}</span>
      <button type="button" on={{ click: noop }}>Add</button>
    </div>
  )
}

const Caption = (props: { data: Model }) => <h4 class="title">{props.data.label}</h4>

function Panel(this: unknown, props: { data: Model }) {
  return (
    <article class={props.data.className}>
      <Caption data={props.data} />
      <Counter data={props.data} />
      <Counter data={props.data} />
    </article>
  )
}

function prepareModels(count: number, build: (data: Model, index: number) => JSX.Element): void {
  models = []
  trees = []
  for (let index = 0; index < count; index++) {
    const data = model()
    models.push(data)
    trees.push(build(data, index))
  }
}

function releaseModels(): void {
  trees = []
  models = []
}

scenario("inflate.component", {
  prepare: count => prepareModels(count, data => <Panel data={data} />),
  run: index => inflator.inflate(trees[index]),
  release: releaseModels,
})

function Stateful(this: { view: { set(value: unknown): void } }, props: { data: Model }) {
  const open = () => this.view.set(<p class="open">Open</p>)
  return (
    <div class="stateful">
      <span class="count">{props.data.count}</span>
      <button type="button" on={{ click: open }}>Open</button>
    </div>
  )
}

scenario("inflate.component.this", {
  prepare: count => prepareModels(count, data => <section><Stateful data={data} /><Stateful data={data} /></section>),
  run: index => inflator.inflate(trees[index]),
  release: releaseModels,
})

interface Row { id: State<number>, label: State<string> }

const ROWS = 100

function makeRows(count: number): Row[] {
  const rows: Row[] = []
  for (let index = 0; index < count; index++) rows.push({ id: new State(index), label: new State("item") })
  return rows
}

function rowView(row: Row) {
  return (
    <tr class="row">
      <td class="col-md-1">{row.id}</td>
      <td class="col-md-4"><a class="label">{row.label}</a></td>
    </tr>
  )
}

let lists: StateArray<JSX.Element>[] = []

scenario("inflate.list", {
  prepare(count) {
    trees = []
    lists = []
    for (let index = 0; index < count; index++) {
      const rows = new StateArray<Row>(makeRows(ROWS))
      rows.reconciler = StateReconciler.IDENTITY
      const views = rows.map(rowView)
      lists.push(views)
      trees.push(<table><tbody>{views}</tbody></table>)
    }
  },
  run: index => inflator.inflate(trees[index]),
  release() { trees = []; lists = [] },
})

scenario("inflate.list.static", {
  prepare(count) {
    trees = []
    for (let index = 0; index < count; index++) trees.push(<table><tbody>{makeRows(ROWS).map(rowView)}</tbody></table>)
  },
  run: index => inflator.inflate(trees[index]),
  release() { trees = [] },
})

function rowFloor(row: Row): HTMLElement {
  const tr = document.createElement("tr")
  tr.className = "row"
  const id = element("td", "col-md-1", tr, row.id.get() as never)
  row.id.subscribe(value => { id.textContent = value as never })
  const cell = element("td", "col-md-4", tr, null)
  const label = element("a", "label", cell, row.label.get())
  row.label.subscribe(value => { label.textContent = value })
  return tr
}

let datasets: Row[][] = []

scenario("inflate.list.floor", {
  prepare(count) {
    datasets = []
    for (let index = 0; index < count; index++) datasets.push(makeRows(ROWS))
  },
  run(index) {
    const table = document.createElement("table")
    const body = table.appendChild(document.createElement("tbody"))
    const rows = datasets[index]
    for (let row = 0; row < rows.length; row++) body.appendChild(rowFloor(rows[row]))
    return table
  },
  release() { datasets = [] },
})

function page(data: Model, index: number) {
  const rows = new StateArray<Row>(makeRows(ROWS))
  rows.reconciler = StateReconciler.IDENTITY
  const cards: JSX.Element[] = []
  for (let card = 0; card < 20; card++) cards.push(staticTree(card))
  const bound: JSX.Element[] = []
  for (let item = 0; item < 20; item++) bound.push(boundTree(data))
  return (
    <main class="page">
      <div class="cards">{cards}</div>
      <div class="bound">{bound}</div>
      <Panel data={data} />
      <Stateful data={data} />
      <table><tbody>{rows.map(rowView)}</tbody></table>
    </main>
  )
}

scenario("inflate.page", {
  prepare: count => prepareModels(count, page),
  run: index => inflator.inflate(trees[index]),
  release: releaseModels,
})

const hostTree = staticFloor()

function walk(node: Node): number {
  let count = 1
  for (let child = node.firstChild; child !== null; child = child.nextSibling) count += walk(child)
  return count
}

scenario("host.clone", {
  run: () => hostTree.cloneNode(true),
})

scenario("host.clone.walk", {
  run() {
    const clone = hostTree.cloneNode(true)
    walk(clone)
    return clone
  },
})

scenario("host.clone.walk.elements", {
  run() {
    const clone = hostTree.cloneNode(true) as Element
    let count = 0
    const all = clone.getElementsByTagName("*")
    for (let index = 0; index < all.length; index++) if (all[index] !== null) count++
    return clone
  },
})

ready()
